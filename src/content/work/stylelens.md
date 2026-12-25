---
title: stylelens
order: 2
line: Finds clothes that look like the one in your picture.
fact: It searches about 44,000 items. The share of good matches in the top five rose from 75.9% to 81.1%.
numbers:
  - { value: 81.1%, label: 'good matches in the top five, was 75.9%' }
  - { value: '44,000', label: 'items to search, roughly' }
did: I used CLIP, a ready-made model that turns pictures into numbers, to compare every item. Then I trained a small layer on top of it that puts items of the same type closer together.
cost: Turning every picture into numbers takes about **40 minutes** on a laptop, once. Training the layer three times takes about **2 minutes**. The gain is in sorting this catalogue by its own types, not in understanding fashion in general.
results:
  columns: [Version, Good matches in the top five]
  rows:
    - [CLIP on its own, 75.9%]
    - ['CLIP with my layer, before training', 74.9 to 75.6%]
    - [CLIP with my layer, 81.1%]
  best: 3
  note: A good match is the same type of item. Measured on 1,000 searches over 9,000 items kept out of training.
code: https://github.com/nisarg-gandhi/stylelens
alt: A bright dress stands in front of a dark cloud of clothes, and thin lines join it to the five most similar dresses.
scene: The bright dress is the picture you give it. The thin lines lead to the five most similar ones.
---
