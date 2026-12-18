"""Learns the two small networks of shared/stems-levels.js and writes their numbers to
shared/stems-levels-data.js. Not part of the site.

A splitter leaves both parts too quiet where they play together. This network looks at
how loud the song, the voice and the music are in 48 pitch ranges and says how much to
turn each part up (at most 12 dB) or down (at most 24 dB), moment by moment. It only
sets levels: it can't add a sound that isn't in the song.

Needs PyTorch 2.8, NumPy and SoundFile, and a folder with:
  songs/train/<name>/mixture.wav and vocals.wav   clips whose real parts are known
      (94 clips of 7 seconds from MUSDB18's free samples; 50 others, songs/test/,
      judge it and are never learned from)
  cache/<model>/train/<name>.npy                  what the model made of each: its vocals,
      float32 (2, samples)

  python learn-levels.py learn <folder> <quick|best> <out.pt>
  python learn-levels.py write <quick.pt> <best.pt>   -> shared/stems-levels-data.js
  python learn-levels.py check <quick.pt> <best.pt>   -> the numbers for tests/stems-cases.js
"""
import base64, glob, os, sys
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

RATE, BANDS, CH = 44100, 48, 24
SHAPES = {'quick': (4096, 1024, 348), 'best': (2048, 512, 690)}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'shared', 'stems-levels-data.js')


def bank(n):
    """Overlapping triangles that add up to 1 for every note of the spectrum."""
    warp = lambda hz: torch.log(1 + torch.as_tensor(hz) / 200.)
    f, lo, hi = torch.arange(n // 2 + 1).float() * RATE / n, warp(30.), warp(17000.)
    p = ((warp(f) - lo) / (hi - lo) * (BANDS - 1)).clamp(0, BANDS - 1)
    low, rows = p.floor().clamp(max=BANDS - 2).long(), torch.arange(len(f))
    b = torch.zeros(len(f), BANDS)
    b[rows, low], b[rows, low + 1] = 1 - (p - low), p - low
    return b


class Levels(nn.Module):
    def __init__(self, hop):
        super().__init__()
        d = 1 if hop == 1024 else 2  # the same stretch of time for both models
        self.place = nn.Parameter(torch.zeros(1, 4, BANDS, 1))
        look = lambda ins, far: nn.Conv2d(ins, CH, 3, padding=(1, far), dilation=(1, far))
        self.a, self.b, self.c, self.d = look(8, d), look(CH, 2 * d), look(CH, 4 * d), nn.Conv2d(CH, 2, 1)
        nn.init.zeros_(self.d.weight); nn.init.zeros_(self.d.bias)

    def forward(self, x):
        x = F.relu(self.a(torch.cat([x, self.place.expand(x.shape[0], -1, -1, x.shape[-1])], 1)))
        x = x + F.relu(self.b(x))
        x = x + F.relu(self.c(x))
        return self.d(x) * 6  # decibels: the voice, the music


def gains(net, song, voice, b):
    even = b / b.sum(0).clamp_min(1e-6)
    loud = lambda z: 10 * torch.log10(torch.einsum('...ft,fb->...bt', (z.abs() ** 2).sum(-3), even) + 1e-7)
    s, v, m = loud(song), loud(voice), loud(song - voice)
    top = s.amax((-1, -2), keepdim=True)
    near = lambda a: (a - top).clamp_min(-80) / 20 + 2
    g = net(torch.stack([near(s), near(v), near(m), (v - m).clamp(-40, 40) / 20], -3))
    g = 12 * torch.tanh(g.clamp_min(0) / 12) - 24 * torch.tanh((-g).clamp_min(0) / 24)
    return 10 ** (torch.einsum('nsbt,fb->nsft', g, b) / 20)


def learn(folder, which, out, steps=1500, too_loud=1.5, exact=0.3):
    import soundfile as sf
    n, hop, _ = SHAPES[which]
    dev = 'mps' if torch.backends.mps.is_available() else 'cpu'
    torch.manual_seed(1)
    window, b = torch.hann_window(n), bank(n).to(dev)
    spec = lambda x: torch.stft(torch.from_numpy(x), n, hop, window=window, return_complex=True, pad_mode='constant')
    wav = lambda path: sf.read(path, dtype='float32', always_2d=True)[0].T.copy()
    clips = []
    for song in sorted(glob.glob(f'{folder}/songs/train/*')):
        clips.append([spec(x) for x in (wav(song + '/mixture.wav'), wav(song + '/vocals.wav'), np.load(f'{folder}/cache/{which}/train/{os.path.basename(song)}.npy'))])
    net = Levels(hop).to(dev)
    opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=1e-3)
    rate = torch.optim.lr_scheduler.OneCycleLR(opt, 4e-3, total_steps=steps)
    length, wide = min(c[0].shape[-1] for c in clips), 256 * 512 // hop
    even = b / b.sum(0).clamp_min(1e-6)
    loud = lambda z: torch.einsum('nfct,fb->nbct', (z.abs() ** 2).permute(0, 2, 1, 3), even).sum(2)
    for step in range(steps):
        batch = []
        for i in np.random.default_rng(step).integers(0, len(clips), 8):
            at = np.random.randint(0, length - wide)
            batch.append([z[..., at:at + wide] for z in clips[i]])
        song, voice, heard = [torch.stack([c[j] for c in batch]).to(dev) for j in range(3)]
        g, loss = gains(net, song, heard, b), 0
        for k, (true, est) in enumerate(((voice, heard), (song - voice, song - heard))):
            made = est * g[:, k:k + 1]
            want, got = loud(true), loud(made)
            floor = want.amax((1, 2), keepdim=True) * 1e-5 + 1e-9
            off = 10 * torch.log10((got + floor) / (want + floor))
            # How far the level is off (too loud counts more: it is the other part heard
            # through), and how far the sound itself is off.
            loss = loss + (torch.where(off > 0, too_loud, 1.) * off.abs()).mean() / 6
            loss = loss + exact * ((made - true).abs() ** 2).sum((1, 2, 3)).div((true.abs() ** 2).sum((1, 2, 3)) + 1e-2).clamp_max(2).sqrt().mean()
        opt.zero_grad(); loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1.)
        opt.step(); rate.step()
        if step % 300 == 299:
            print(step + 1, round(loss.item(), 4), flush=True)
    torch.save({k: v.cpu() for k, v in net.state_dict().items()}, out)


def numbers(path):
    d = torch.load(path, map_location='cpu', weights_only=True)
    names = ['place'] + [f'{layer}.{kind}' for layer in 'abcd' for kind in ('weight', 'bias')]
    return np.concatenate([d[k].numpy().ravel() for k in names]).astype('<f4')


def write(quick, best):
    text = {k: base64.b64encode(numbers(p).tobytes()).decode() for k, p in (('quick', quick), ('best', best))}
    with open(OUT, 'w') as f:
        f.write("/* shared/stems-levels-data.js: the numbers of the two small networks of\n"
                " * ./stems-levels.js, one for each model (32-bit floats, base64). Learned on 94\n"
                " * clips of 7 seconds whose real parts are known, by tests/tools/learn-levels.py. */\n"
                f"export const LEVELS = {{\n  quick: '{text['quick']}',\n  best: '{text['best']}',\n}};\n")


def check(quick, best):
    for which, path in (('quick', quick), ('best', best)):
        n, hop, frames = SHAPES[which]
        bins = 2048 if which == 'quick' else 1025
        net = Levels(hop); net.load_state_dict(torch.load(path, map_location='cpu', weights_only=True))
        b, f = torch.arange(bins).double()[:, None], torch.arange(frames).double()[None]
        wave = lambda c: 40 / (1 + b / 30) * torch.sin(b * .7 + f * .13 + c) * (1 + torch.sin(f * .05))
        song = torch.stack([torch.complex(wave(0), wave(1)), torch.complex(wave(2), wave(3))]).to(torch.complex64)[None]
        voice = song * (.5 + .45 * torch.sin(b * .02 + f * .03)).float()
        with torch.no_grad():
            g = gains(net, song, voice, bank(n)[:bins])[0]
        spots = [(5, 0), (60, 100), (300, frames // 2), (900, frames - 1)]
        print(f"  {which}: [{', '.join(f'[{x}, {y}, {g[0, x, y]:.4f}, {g[1, x, y]:.4f}]' for x, y in spots)}],")


if __name__ == '__main__':
    {'learn': learn, 'write': write, 'check': check}[sys.argv[1]](*sys.argv[2:])
