"""Makes shared/vendor/beat-this/beats.onnx from Beat This!'s small model
(see the README there). Only needed if the model changes.

In a folder outside the repo (Python 3.10 or later):
    git clone https://github.com/CPJKU/beat_this
    python3 -m venv venv
    venv/bin/pip install ./beat_this torch==2.8.0 onnx==1.17.0 onnxruntime==1.19.2
    venv/bin/python <repo>/tests/tools/export-beat-this.py <small0.ckpt> <output folder>
"""
import os, sys
import numpy as np, onnx, onnxruntime, torch
from onnx import TensorProto, helper, numpy_helper
from beat_this.inference import load_model


class Both(torch.nn.Module):
    """The two lines the model draws (a beat, a first beat) side by side."""
    def __init__(self, net):
        super().__init__()
        self.net = net

    def forward(self, x):
        out = self.net(x)
        return torch.stack([out['beat'], out['downbeat']], 1)


checkpoint, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
model = Both(load_model(checkpoint)).eval()
path = os.path.join(out, 'beats.onnx')
with torch.no_grad():
    model(torch.rand(1, 1500, 128))  # fills its tables of positions
    torch.onnx.export(model, torch.rand(1, 1500, 128), path, input_names=['mel'], output_names=['beats'], opset_version=17, dynamo=False)
# The big tables in half precision, widened again when the model loads.
graph = onnx.load(path)
kept, casts = [], []
for t in graph.graph.initializer:
    a = numpy_helper.to_array(t)
    if a.dtype == np.float32 and a.size > 64:
        kept.append(numpy_helper.from_array(a.astype(np.float16), t.name + '_h'))
        casts.append(helper.make_node('Cast', [t.name + '_h'], [t.name], to=TensorProto.FLOAT))
    else:
        kept.append(t)
# The same table of positions is written out for every layer: one copy is enough.
seen, same, nodes = {}, {}, []
for n in graph.graph.node:
    if n.op_type == 'Constant':
        a = numpy_helper.to_array(n.attribute[0].t)
        key = (a.dtype.str, a.shape, a.tobytes())
        if key in seen:
            same[n.output[0]] = seen[key]
            continue
        seen[key] = n.output[0]
    nodes.append(n)
for n in nodes:
    for i, name in enumerate(n.input):
        n.input[i] = same.get(name, name)
del graph.graph.initializer[:], graph.graph.node[:]
graph.graph.initializer.extend(kept)
graph.graph.node.extend(casts + nodes)
onnx.checker.check_model(graph)
onnx.save(graph, path)
x = torch.rand(1, 1500, 128) * 4
a = onnxruntime.InferenceSession(path).run(None, {'mel': x.numpy()})[0]
with torch.no_grad():
    b = model(x).numpy()
print(path, os.path.getsize(path), 'bytes, largest difference', float(np.abs(a - b).max()))
