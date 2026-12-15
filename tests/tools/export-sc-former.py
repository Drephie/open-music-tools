"""Makes shared/vendor/sc-former/vocals.onnx: the vocals part of SC-Former Small
(Roman Solovyev's Music-Source-Separation-Training, MIT; see the README there).
Only needed if the model changes.

In a folder outside the repo (Python 3.9 or later):
    git clone https://github.com/ZFTurbo/Music-Source-Separation-Training msst
    python3 -m venv venv
    venv/bin/pip install torch==2.8.0 onnx==1.17.0 onnxruntime==1.19.2 einops pyyaml
    (download the .ckpt and .yaml named in the README)
    venv/bin/python <repo>/tests/tools/export-sc-former.py msst model.ckpt model.yaml vocals.onnx

The model is a big sum over the song's spectrum (4096-sample pieces, every 1024).
The spectrum is made and turned back into sound by shared/stems-rules.js; only the
network in between is in the file: spectrum in (1, 4, 2048, 348), vocals mask out.
"""
import os, sys
import numpy as np, onnx, onnxruntime, torch, yaml
from onnx import TensorProto, helper, numpy_helper

msst, ckpt, config, path = sys.argv[1:5]
sys.path.insert(0, msst)
from models.sc_former import sc_former as sc

FRAMES = 348  # 8 seconds
TRACED = 28  # the converter keeps every step in memory, so it sees a short piece; the
# tables that depend on the length are swapped for the full-size ones afterwards


def tables(n, inverse):
    bins = n // 2 + 1
    eye = torch.eye(bins if inverse else n, dtype=torch.float64)
    if inverse:
        re = torch.fft.irfft(torch.complex(eye, torch.zeros_like(eye)), n=n, dim=1, norm='ortho')
        im = torch.fft.irfft(torch.complex(torch.zeros_like(eye), eye), n=n, dim=1, norm='ortho')
    else:
        z = torch.fft.rfft(eye, dim=1, norm='ortho')
        re, im = z.real, z.imag
    return re.float(), im.float()


def turns(n):
    """The rotary embedding of n places: what to multiply by, and what to multiply the swapped pairs by."""
    speeds = 1. / (10000 ** (torch.arange(0, 64, 2).float() / 64))
    angles = (torch.arange(n).float()[:, None] * speeds[None]).repeat_interleave(2, dim=-1)
    sign = torch.ones(64)
    sign[0::2] = -1
    return angles.cos(), angles.sin() * sign


class Dft(torch.nn.Module):
    """The network's own Fourier transforms over time, as plain matrix products (ONNX Runtime Web has no inverse one)."""
    def __init__(self, n, inverse):
        super().__init__()
        re, im = tables(n, inverse)
        self.inverse = inverse
        self.register_buffer('re', re)
        self.register_buffer('im', im)

    def forward(self, x):
        if self.inverse:
            half = x.shape[1] // 2
            return x[:, :half] @ self.re + x[:, half:] @ self.im
        return torch.cat([x @ self.re, x @ self.im], 1)


class Attention(torch.nn.Module):
    """The same attention, written out in plain steps."""
    def __init__(self, old, places):
        super().__init__()
        self.old = old
        c, s = turns(places)
        self.register_buffer('turn_c', c)
        self.register_buffer('turn_s', s)
        self.register_buffer('swap', torch.arange(64).view(-1, 2).flip(-1).flatten())

    def forward(self, x):
        old, heads = self.old, self.old.heads
        x = old.norm(x)
        lines, places = x.shape[0], x.shape[1]
        q, k, v = (t.reshape(lines, places, heads, 64).transpose(1, 2) for t in old.to_qkv(x).chunk(3, -1))
        q = q * self.turn_c + q.index_select(-1, self.swap) * self.turn_s
        k = k * self.turn_c + k.index_select(-1, self.swap) * self.turn_s
        out = ((q * old.scale) @ k.transpose(2, 3)).softmax(-1) @ v
        out = out * old.to_gates(x).sigmoid().transpose(1, 2).unsqueeze(-1)
        return old.to_out(out.transpose(1, 2).reshape(lines, places, heads * 64))


class InGroups(torch.nn.Module):
    """A transformer over many separate lines, a few lines at a time: less memory again."""
    def __init__(self, old, groups):
        super().__init__()
        self.old = old
        self.groups = groups

    def forward(self, x):
        x = x.reshape(self.groups, -1, x.shape[1], x.shape[2])
        return torch.cat([self.old(x[g]) for g in range(self.groups)], 0)


class Vocals(torch.nn.Module):
    def __init__(self, net, frames, bins):
        super().__init__()
        self.net = net
        for i, layer in enumerate(net.separation_net.dp_modules):
            net.separation_net.feature_conversion[i] = Dft(frames, i % 2 == 1)
            for path, places in ((layer.freq_layer, bins), (layer.time_layer, frames // 2 + 1 if i % 2 else frames)):
                for block in path.layers:
                    block[0] = Attention(block[0], places)
            layer.freq_layer = InGroups(layer.freq_layer, 5 if i % 2 else 4)  # 175 or 348 moments
            layer.time_layer = InGroups(layer.time_layer, next(g for g in (8, 7, 6, 5, 9, 11, 4, 3, 2, 1) if bins % g == 0))

    def forward(self, spec):
        net = self.net
        x, kept = net.first_conv(spec), []
        for layer in net.encoder:
            x, skip, lengths, original = layer(x)
            kept.append((skip, lengths, original))
        x = net.separation_net(x)
        for fusion, up in net.decoders['vocals']:
            skip, lengths, original = kept.pop()
            x = up(fusion(x, skip), lengths, original)
        return torch.nn.functional.glu(x, dim=1)


with open(config) as f:
    model_config = yaml.load(f, Loader=yaml.FullLoader)['model']
net = sc.SCFormer(**model_config)
state = torch.load(ckpt, map_location='cpu', weights_only=True)
for key in ('state', 'state_dict', 'model'):
    if isinstance(state.get(key), dict):
        state = state[key]
net.load_state_dict({k.replace('_orig_mod.', ''): v.float() for k, v in state.items()})
x = torch.randn(1, 4, 2048, FRAMES) * 10
with torch.no_grad():
    # What the untouched model says, to compare with: its vocals mask.
    seen = []
    keep = net.decoders['vocals'][-1][1].register_forward_hook(lambda *a: seen.append(torch.nn.functional.glu(a[2], dim=1)))
    places = []
    bins = net.encoder[-1].register_forward_hook(lambda *a: places.append(a[2][0].shape[2]))
    net.stft = lambda audio, frames: torch.view_as_complex(x.view(1, 2, 2, 2048, FRAMES).permute(0, 1, 3, 4, 2).contiguous())
    net(torch.zeros(1, 2, 352800), active_stem_ids=[0])
    keep.remove(); bins.remove()
    want = seen[0].numpy()
    short = Vocals(net, TRACED, places[0]).eval()
    torch.onnx.export(short, x[..., :TRACED], path, input_names=['spec'], output_names=['mask'], opset_version=17,
                      dynamic_axes={'spec': {3: 'frames'}, 'mask': {3: 'frames'}}, do_constant_folding=False, dynamo=False)
full = {}
for i in range(net.separation_net.num_layers):
    at = f'net.separation_net.feature_conversion.{i}.'
    full[at + 're'], full[at + 'im'] = tables(FRAMES, i % 2 == 1)
    at = f'net.separation_net.dp_modules.{i}.time_layer.old.layers.0.0.'
    full[at + 'turn_c'], full[at + 'turn_s'] = turns(FRAMES // 2 + 1 if i % 2 else FRAMES)

# The big tables in half precision, widened again when the model loads.
graph = onnx.load(path)
for end in (graph.graph.input[0], graph.graph.output[0]):
    end.type.tensor_type.shape.dim[3].dim_value = FRAMES
swapped = 0
kept, casts = [], []
for t in graph.graph.initializer:
    a = numpy_helper.to_array(t)
    if t.name in full:
        a, swapped = full[t.name].numpy(), swapped + 1
        kept.append(numpy_helper.from_array(a, t.name))
    elif a.dtype == np.float32 and a.size > 64:
        kept.append(numpy_helper.from_array(a.astype(np.float16), t.name + '_h'))
        casts.append(helper.make_node('Cast', [t.name + '_h'], [t.name], to=TensorProto.FLOAT))
    else:
        kept.append(t)
assert swapped == 8, swapped  # equal tables are kept once: 4 of the transforms, 4 of the turns
nodes = list(graph.graph.node)
del graph.graph.initializer[:], graph.graph.node[:]
graph.graph.initializer.extend(kept)
graph.graph.node.extend(casts + nodes)
onnx.checker.check_model(graph)
onnx.save(graph, path)
got = onnxruntime.InferenceSession(path).run(None, {'spec': x.numpy()})[0]
print(path, os.path.getsize(path), 'bytes', got.shape, 'largest difference', float(np.abs(got - want).max()), 'of', float(np.abs(want).max()))
