"""Makes shared/vendor/bs-polarformer/vocals.onnx from BS PolarFormer (Roman
Solovyev's Music-Source-Separation-Training, MIT; see the README there).
Only needed if the model changes. The same folder and tools as
export-sc-former.py, then:

    venv/bin/python <repo>/tests/tools/export-polarformer.py model.ckpt vocals.onnx

The network is written out here in plain steps that browsers can run; the weights
are the published ones. The spectrum (2048-sample pieces, every 512) is made and
turned back into sound by shared/stems-rules.js: spectrum in (1, 4, 1025, 690: real
and imaginary parts of the left, then of the right), vocals mask out. It counts in
half precision (a third faster; the graphics chip must know "shader-f16"), and the
weights are kept in 8 bits, each output with its own scale: half the download for
0.04 dB (measured on 50 clips).
"""
import os, sys
import numpy as np, onnx, onnxruntime, torch
import torch.nn.functional as F
from onnx import TensorProto, helper, numpy_helper

ckpt, path = sys.argv[1:3]
FRAMES = 690  # 8 seconds
TRACED = 24  # the converter sees a short piece; the tables that depend on the length are swapped afterwards
DEPTH, HEADS, HEAD = 12, 8, 64
BANDS = [(24, 2), (12, 4), (8, 12), (8, 24), (8, 48), (1, 128), (1, 129)]  # how many, how many notes in each
KIND = torch.float16
wide = lambda x: x.to(torch.float32)
AT_ONCE = 8  # the long attention tables are made for a few bands at a time: less memory

state = torch.load(ckpt, map_location='cpu', weights_only=True)
for key in ('state', 'state_dict', 'model'):
    if isinstance(state.get(key), dict):
        state = state[key]
state = {k.replace('_orig_mod.', '').replace('module.', ''): v.float() for k, v in state.items()}
used = set()


def weight(name):
    used.add(name)
    return state[name]


def turns(places, bias):
    """What turns the queries and the keys of n places (PoPE: polar embedding)."""
    f = torch.arange(places).float()[:, None] * 10000 ** -(torch.arange(HEAD).float() / HEAD)
    b = bias.clamp(-2 * np.pi, 0)[:, None, :]
    return f.cos(), f.sin(), b.cos(), b.sin()


def level(x, gamma):
    # Squares are too big for half precision.
    return (wide(x) / ((wide(x) * wide(x)).sum(-1, keepdim=True) + 1e-24).sqrt()).to(KIND) * gamma


def softplus(x):
    return torch.relu(x) + torch.log(1 + torch.exp(-x.abs()))


class Layer(torch.nn.Module):
    def __init__(self, at):
        super().__init__()
        w = lambda name, part: self.register_buffer(name, weight(at + part))
        w('n1', '0.norm.gamma'); w('qkv', '0.to_qkv.weight'); w('gw', '0.to_gates.weight'); w('gb', '0.to_gates.bias'); w('out', '0.to_out.0.weight')
        w('n2', '1.net.0.gamma'); w('aw', '1.net.1.weight'); w('ab', '1.net.1.bias'); w('bw', '1.net.4.weight'); w('bb', '1.net.4.bias')
        self.n1.mul_(16); self.n2.mul_(16)  # the square root of the 256 numbers kept for each place

    def forward(self, x, lines, places, turn):
        fc, fs, bc, bs = turn
        y = level(x, self.n1)
        q, k, v = (t.reshape(lines, places, HEADS, HEAD).transpose(1, 2) for t in (y @ self.qkv.T).chunk(3, -1))
        q, k = softplus(q), softplus(k)
        q = torch.cat([q * fc, q * fs], -1)
        k = torch.cat([k * (fc * bc - fs * bs), k * (fs * bc + fc * bs)], -1)
        out = ((q * HEAD ** -0.5) @ k.transpose(2, 3)).softmax(-1) @ v
        out = out * (y @ self.gw.T + self.gb).sigmoid().transpose(1, 2).unsqueeze(-1)
        x = out.transpose(1, 2).reshape(lines, places, HEADS * HEAD) @ self.out.T + x
        return F.gelu(level(x, self.n2) @ self.aw.T + self.ab) @ self.bw.T + self.bb + x


class Vocals(torch.nn.Module):
    def __init__(self, frames):
        super().__init__()
        self.time = torch.nn.ModuleList([Layer(f'layers.{i}.0.layers.0.') for i in range(DEPTH)])
        self.freq = torch.nn.ModuleList([Layer(f'layers.{i}.1.layers.0.') for i in range(DEPTH)])
        # One bias for all the layers; each layer keeps a copy of it.
        bias = [weight(f'layers.0.{k}.layers.0.0.pope_embed.bias') for k in (0, 1)]
        for k, (places, name) in enumerate(((frames, 'turn_t'), (sum(n for n, _ in BANDS), 'turn_f'))):
            for j, t in enumerate(turns(places, bias[k])):
                self.register_buffer(f'{name}{j}', t)
        first = 0
        for g, (n, notes) in enumerate(BANDS):
            each = range(first, first + n)
            stack = lambda part, flip=False: torch.stack([weight(part.format(i)).T if flip else weight(part.format(i)) for i in each])
            self.register_buffer(f'i{g}n', stack('band_split.to_features.{}.0.gamma')[:, None] * (4 * notes) ** 0.5)
            self.register_buffer(f'i{g}w', stack('band_split.to_features.{}.1.weight', True))
            self.register_buffer(f'i{g}b', stack('band_split.to_features.{}.1.bias')[:, None])
            for j, part in enumerate(('0', '2')):
                self.register_buffer(f'o{g}w{j}', stack('mask_estimators.0.to_freqs.{}.0.' + part + '.weight', True))
                self.register_buffer(f'o{g}b{j}', stack('mask_estimators.0.to_freqs.{}.0.' + part + '.bias')[:, None])
            first += n
        self.register_buffer('last', weight('final_norm.gamma') * 16)

    def forward(self, spec):
        x = spec[0].permute(2, 1, 0)  # moments, notes, 4
        parts, at = [], 0
        for g, (n, notes) in enumerate(BANDS):
            p = x[:, at:at + n * notes].reshape(-1, n, notes * 4).transpose(0, 1)
            parts.append(level(p, getattr(self, f'i{g}n')) @ getattr(self, f'i{g}w') + getattr(self, f'i{g}b'))
            at += n * notes
        x = torch.cat(parts, 0)  # bands, moments, 256
        bands = sum(n for n, _ in BANDS)
        turn_t = [getattr(self, f'turn_t{j}') for j in range(4)]
        turn_f = [getattr(self, f'turn_f{j}') for j in range(4)]
        for time, freq in zip(self.time, self.freq):
            x = torch.cat([time(x[a:a + AT_ONCE], min(AT_ONCE, bands - a), -1, turn_t) for a in range(0, bands, AT_ONCE)], 0)
            x = freq(x.transpose(0, 1), -1, bands, turn_f).transpose(0, 1)
        x = level(x, self.last)
        out, at = [], 0
        for g, (n, notes) in enumerate(BANDS):
            y = torch.tanh(x[at:at + n] @ getattr(self, f'o{g}w0') + getattr(self, f'o{g}b0')) @ getattr(self, f'o{g}w1') + getattr(self, f'o{g}b1')
            a, b = y.chunk(2, -1)
            out.append((a * b.sigmoid()).transpose(0, 1).reshape(-1, n * notes, 4))
            at += n
        return wide(torch.cat(out, 1)).permute(2, 1, 0).unsqueeze(0)


if __name__ == '__main__':
    x = torch.randn(1, 4, 1025, FRAMES) * 10
    with torch.no_grad():
        net = Vocals(FRAMES).eval()
        missed = [k for k in state if k not in used and 'pope_embed' not in k]
        assert not missed, missed[:5]
        want = net(x).numpy()
        net = net.to(KIND)
        full = {f'turn_t{j}': getattr(net, f'turn_t{j}') for j in range(2)}
        for j, t in enumerate(turns(TRACED, weight('layers.0.0.layers.0.0.pope_embed.bias'))[:2]):
            setattr(net, f'turn_t{j}', t.to(KIND))
        torch.onnx.export(net, x[..., :TRACED], path, input_names=['spec'], output_names=['mask'], opset_version=17,
                          dynamic_axes={'spec': {3: 'frames'}, 'mask': {3: 'frames'}}, do_constant_folding=False, dynamo=False)
    # The big tables in 8 bits, widened again when the model loads.
    graph = onnx.load(path)
    for end in (graph.graph.input[0], graph.graph.output[0]):
        end.type.tensor_type.shape.dim[3].dim_value = FRAMES
    kept, wider, swapped = [], [], 0
    for t in graph.graph.initializer:
        a = numpy_helper.to_array(t)
        if t.name in full:
            kept.append(numpy_helper.from_array(full[t.name].numpy().astype(a.dtype), t.name)); swapped += 1
        elif a.dtype == np.float16 and a.size > 4096 and 'turn' not in t.name:
            # One scale for each number that comes out: stacked bands are in x out, the others out x in.
            a = a.astype(np.float32)
            scale = np.maximum(np.abs(a).max(-2 if a.ndim == 3 else 1, keepdims=True) / 127, 1e-9)
            kept += [numpy_helper.from_array(np.round(a / scale).astype(np.int8), t.name + '_q'), numpy_helper.from_array(scale.astype(np.float32), t.name + '_s')]
            wider += [helper.make_node('Cast', [t.name + '_q'], [t.name + '_w'], to=TensorProto.FLOAT), helper.make_node('Mul', [t.name + '_w', t.name + '_s'], [t.name + '_f']),
                      helper.make_node('Cast', [t.name + '_f'], [t.name], to=TensorProto.FLOAT16)]
        else:
            kept.append(t)
    assert swapped == 2, swapped
    nodes = list(graph.graph.node)
    del graph.graph.initializer[:], graph.graph.node[:]
    graph.graph.initializer.extend(kept)
    graph.graph.node.extend(wider + nodes)
    onnx.checker.check_model(graph)
    onnx.save(graph, path)
    got = onnxruntime.InferenceSession(path).run(None, {'spec': x.numpy()})[0]
    print(path, os.path.getsize(path), 'bytes', got.shape, 'largest difference', float(np.abs(got - want).max()), 'of', float(np.abs(want).max()))
