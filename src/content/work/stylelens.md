---
title: stylelens
order: 2
line: Visual search for fashion products.
text:
  - You give it a photo of a product, and it finds the most similar items in a catalogue of about 44,000 products.
  - Each image is turned into a vector with OpenAI’s pretrained CLIP model. On top of that, I trained a small extra layer that makes items of the same product type sit closer together.
results:
  columns: [Model, Precision@5]
  rows:
    - [Pretrained CLIP, '0.759']
    - ['CLIP + the same layer, untrained', 0.749 to 0.756]
    - [CLIP + trained layer, '0.811']
  best: 3
  note: Precision@5 is the fraction of the top 5 results that are the same product type as the photo.
code: https://github.com/nisarg-gandhi/stylelens
alt: A bright dress stands in front of a dark cloud of clothes, and thin lines join it to the five most similar dresses.
---
