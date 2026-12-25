---
title: serving-labs
order: 1
line: A text classifier that runs four times faster on an ordinary laptop, with no graphics card.
fact: It handles 613 requests a second, up from 153, and accuracy fell by about one point.
numbers:
  - { value: 4×, label: as many requests a second }
  - { value: 79 ms, label: 'slowest 1% wait, was 610' }
  - { value: 67 MB, label: 'model size, was 268' }
did: I took DistilBERT, compressed its numbers from 32 bits to 8, and tested four ways of serving it to 64 users at once.
cost: Accuracy fell by about one point, from **91.06%** to **90.02%**. Batching helped the original but slowed the compressed one.
results:
  columns: [Version, Requests a second, Slowest 1% wait]
  rows:
    - [Original model, '153', 610 ms]
    - ['Original, batched', '222', 320 ms]
    - ['Compressed, batched', '493', 160 ms]
    - [Compressed, '613', 79 ms]
  best: 4
  note: Middle result of three runs on an i5 laptop.
code: https://github.com/nisarg-gandhi/serving-labs
alt: Light pours through four gates in a dark wall, each gate brighter than the last, as a Formula 1 car drives past.
scene: Each gate is one version I tested. The more light comes through, the more requests it handles.
---
