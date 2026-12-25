---
title: cifar-diffusion
order: 3
line: Turns random noise into small pictures, one step at a time.
fact: A diffusion model built from scratch, with 1,000 steps and 50 rounds of training.
numbers:
  - { value: '1,000', label: steps from noise to picture }
  - { value: '50', label: rounds of training }
  - { value: 32 × 32, label: pixels in each picture }
did: I wrote the noise maths and the network myself in PyTorch, without a ready-made diffusion library. I trained it on CIFAR-10, a set of small photos, using one T4 graphics card.
note: The boat in the scene is a drawing. It did not come from the model.
code: https://github.com/nisarg-gandhi/cifar-diffusion-scratch
alt: Five square frames in a row, going from random noise to a clear picture of a sailing boat under a moon.
scene: It starts as pure noise in the far frame and becomes a picture in the near one.
---
