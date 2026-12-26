---
title: serving-labs
order: 1
line: Serving ML models under load on a CPU.
text:
  - 'A FastAPI endpoint serves a sentiment classifier, DistilBERT. It is load-tested with Locust, and each optimization is measured one at a time: ONNX Runtime, dynamic batching, INT8 quantization, Docker, and metrics with Prometheus and Grafana.'
  - A second part serves a small LLM, Qwen2.5-1.5B-Instruct, with llama.cpp on the same CPU.
results:
  columns: [Setup, Requests/s, p50, p99]
  rows:
    - [FP32, '153', 330 ms, 610 ms]
    - [FP32 + batching, '222', 230 ms, 320 ms]
    - [INT8 + batching, '493', 72 ms, 160 ms]
    - [INT8, '613', 43 ms, 79 ms]
  best: 4
  note: ONNX Runtime on an i5-12500H laptop, 64 users, median of 3 runs. INT8 lowers accuracy from 91.06% to 90.02%.
code: https://github.com/nisarg-gandhi/serving-labs
alt: Light pours through four gates in a dark wall, each gate brighter than the last, as a Formula 1 car drives past.
---
