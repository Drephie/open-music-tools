"""Makes shared/vendor/lv-chordia/chords-1..5.onnx from the Python package
lv-chordia 1.1.0 (see the README there). Only needed if the models change.

In a folder outside the repo (Python 3.9 or later):
    python3 -m venv venv
    venv/bin/pip install lv-chordia==1.1.0 torch==2.8.0 onnx==1.17.0 onnxruntime==1.19.2
    venv/bin/python <repo>/tests/tools/export-lv-chordia.py <output folder>
"""
import os, sys
import numpy as np, onnx, onnxruntime, torch
from onnx import TensorProto, helper, numpy_helper
import lv_chordia.chord_recognition  # the package also has a function of this name
lv = sys.modules['lv_chordia.chord_recognition']


class AllProbs(torch.nn.Module):
    """The network's six groups of scores as probabilities, side by side."""
    def __init__(self, net):
        super().__init__()
        self.net = net

    def forward(self, x):
        return torch.cat([torch.softmax(group, 1) for group in self.net(x)], 1)


out = sys.argv[1]
os.makedirs(out, exist_ok=True)
for i, name in enumerate(lv.MODEL_NAMES):
    model = AllProbs(lv.NetworkInterface(lv.ChordNet(None), name, load_checkpoint=False).net.eval())
    path = os.path.join(out, f'chords-{i + 1}.onnx')
    torch.onnx.export(model, torch.rand(1, 1200, 252), path, input_names=['cqt'], output_names=['probs'],
                      dynamic_axes={'cqt': {1: 'frames'}, 'probs': {0: 'frames'}}, opset_version=17, dynamo=False)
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
    nodes = list(graph.graph.node)
    del graph.graph.initializer[:], graph.graph.node[:]
    graph.graph.initializer.extend(kept)
    graph.graph.node.extend(casts + nodes)
    onnx.checker.check_model(graph)
    onnx.save(graph, path)
    x = torch.rand(1, 701, 252) * 0.3
    a = onnxruntime.InferenceSession(path).run(None, {'cqt': x.numpy()})[0]
    with torch.no_grad():
        b = model(x).numpy()
    print(path, os.path.getsize(path), 'bytes, largest difference', float(np.abs(a - b).max()))
