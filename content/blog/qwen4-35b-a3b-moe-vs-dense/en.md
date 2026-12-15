---
title: "Qwen4-35B-A3B: why a 35B model runs as fast as a 3B one"
date: 2026-12-15
description: A side-by-side look at a regular dense model and Qwen4-35B-A3B (MoE, hybrid attention, n-gram table, MTP), why it runs on personal machines, and what that changes for people who run AI infrastructure.
tags: [ai, llm, infra, moe]
home: true
cover: cover.webp
---

In early December 2026, Qwen released Qwen4-35B-A3B under Apache 2.0. Within days, people running models locally were posting numbers from every kind of machine, from a 12GB RTX 3060 to an M5 Max Mac. What caught everyone's attention: a model whose quality competes with ~27B dense models generates text almost as fast as a 3B model. This post explains how, by putting it next to a regular dense model, and lists what people who run AI infrastructure should take from it.

## Reading the name: what 35B-A3B means

- **35B** is the total parameter count of the main network. It decides **how much memory you need** to hold the model.
- **A3B** (Active 3B) is the number of parameters actually used for **each token**. It decides **how much compute and how many bytes each token costs**.

For a dense model the two are equal: a 27B model uses all 27B parameters for every token. For Qwen4-35B-A3B they differ by more than 10×. Every speed difference comes from this.

A note on the numbers: the model card says "35B with 3B activated, plus 20B n-gram embedding and 2B MTP", so the files hold about 57B parameters. The Hugging Face blog, written with the Qwen team, estimates about 3.8B active per token. This post uses "about 3–4B active".

## How a dense model works

A dense model is one worker who does every job: each token passes through every layer and is multiplied by the full weight matrix at each one.

During generation (decode), each step produces one token, so the GPU is limited not by compute but by **how fast it can read the weights from memory**. A rough but useful estimate:

> Generation speed (tokens/s, one request) ≈ memory bandwidth ÷ bytes of weights read per token.

A 27B dense model at 4-bit is about 15GB of weights, and each token reads nearly all of it. On a card with about 1TB/s of bandwidth, the theoretical ceiling is around 60 tokens/s, and real numbers are lower. The only ways to go faster are a card with more bandwidth, or a smaller (usually worse) model.

## Four things Qwen4-35B-A3B does differently

### 1. Mixture of Experts: each token calls only a few experts

Each feed-forward layer has **256** small experts. A router picks **8** for each token, plus **1 shared expert** every token goes through. The rest, nearly 97% of that layer's experts, sit in memory unread.

Back to the formula: bytes read per token now correspond to about 3–4B parameters, not 35B. At 4-bit that is around 2GB instead of the dense 27B's 15GB. That is why one community benchmark on an H200 measured about **354 tokens/s** for Qwen4-35B-A3B versus about **50 tokens/s** for the dense Qwen3.8-27B (a single source, so treat it as indicative).

The price: **memory must still hold all 35B**, because the next token may call different experts. MoE saves bandwidth and compute, not capacity.

### 2. Hybrid attention: most layers have no KV cache that grows with length

Classic dense models use full attention in every layer. Each new token looks back at every earlier token, and the KV cache grows linearly with context. At long context, the KV cache can outgrow the weights.

Qwen4-35B-A3B has 40 layers in the pattern **3 Gated DeltaNet layers, then 1 Qwen Sparse Attention layer**, repeated 10 times:

- **Gated DeltaNet** (30 layers) is a kind of linear attention. Instead of storing every token, it compresses history into a **fixed-size state**. At 1 thousand or 1 million tokens, the state is the same size.
- **Qwen Sparse Attention** (10 layers) still keeps a KV cache, but each query reads only about 2,048 of the most relevant tokens (512 blocks) instead of all of them.

That makes the native **1,048,576-token** context practical on normal hardware. One test on an M1 Ultra Mac measured about 100 tokens/s at 1K context and still about 37 tokens/s near 1 million tokens deep (single source).

### 3. A 20B n-gram table that can live outside the GPU

In layer 2, the model looks up an n-gram (bigram, trigram) embedding table of about 20B parameters. Each token reads only a few rows, so the table doesn't need to be in VRAM. According to the run guides, vLLM keeps it in host RAM, and local builds can keep it on SSD through mmap. That is how a 3-bit build runs in about 18GB of RAM+VRAM plus about 20GB of free SSD.

### 4. MTP: guess a few tokens, check them in one pass

The model ships with a small **Multi-Token Prediction** layer used as the draft for speculative decoding: the small layer guesses 2–3 tokens ahead, the main model checks the whole group in one pass and keeps the ones that were right. The Hugging Face blog reports that MTP speeds up llama.cpp generation on Apple M5 by about 22%. The model card also notes the MTP layer was replaced on 7 December, so numbers from before that date may be stale.

## Side by side

| | Dense ~27B | Qwen4-35B-A3B | What it means |
|---|---|---|---|
| Parameters used per token | ~27B (all) | ~3–4B | Far fewer bytes to read, so far faster decode |
| Parameters held in memory | ~27B | 35B + 20B n-gram table (can sit off-GPU) + 2B MTP | Still needs lots of RAM/VRAM, but split across GPU / RAM / SSD |
| Attention | Full attention in every layer | 30 linear + 10 sparse layers | Small KV cache, 1M-token context is practical |
| Decode speed-up | Needs a separate draft model | Built-in MTP | Speculative decoding "for free" |
| H200, one request | ~50 tokens/s (Qwen3.8-27B) | ~330–354 tokens/s | From the HF blog and one community benchmark |
| Common 24GB card | Fits at 4-bit, slow | Fits at 3-bit, part offloaded to RAM | RTX 3090 + DDR4 reached about 110 tokens/s when tuned (single source) |

## Why it set off the local AI crowd

1. **Ordinary hardware is enough.** Quality close to a 27B model used to mean a few dozen tokens/s on a high-end card. Now a 12GB RTX 3060 with regular RAM reaches 30–40 tokens/s (single source), and Macs with large unified memory are a great fit.
2. **Day-one support.** vLLM, SGLang, llama.cpp, MLX, Ollama and Transformers could run it at release, with official GGUF, MLX and FP8 builds. Nobody had to wait weeks, as with past new architectures.
3. **Apache 2.0.** Companies can use, fine-tune and self-host it commercially without custom terms.
4. **Good enough for real work.** Text, image and video input, thinking mode with several levels, tool calling, and a 1M-token context. The HF blog calls it comparable to Qwen3.8-Flash-Next, and Artificial Analysis ranks it first among open-weight models of its size (as reported by a news outlet).
5. **Inference cost for agents.** Agents call the model dozens of times per task. Fast decode on cheap hardware changes the cost math.

## What to watch out for

- **Memory is still the limit.** "3B active" doesn't mean it runs on an 8GB machine. A 4-bit build needs about 30–35GB in total.
- **The advantage shrinks under load.** With one request, each token touches a few experts. Batch dozens of requests and different tokens call different experts, so the GPU ends up reading most of the weights. The bandwidth edge narrows, and how experts are spread across GPUs (expert parallelism) starts to matter.
- **It talks a lot.** One evaluation found answers about 82% longer than the median of its class. More tokens means slower and costlier answers, even if each token is cheap.
- **Quality isn't proven yet.** One community evaluation saw language mixing, invented legal citations and tool-call failures at high thinking levels. Run evals on your own tasks before switching.
- **The software is young.** Several engines only support it on unreleased main branches, flags are changing, and sources disagree on the value that turns thinking off (`off` or `none`).

## Wrapping up

A dense model bets on "every parameter for every token". Qwen4-35B-A3B separates two questions that used to be one: **how much the model knows** (total parameters, held in memory) and **how much each token costs** (active parameters, which set the speed). Add hybrid attention so long context doesn't blow up memory, an n-gram table that can move off the GPU, and MTP to guess tokens ahead, and you get quality close to a large model at speeds close to a small one.

For infrastructure people, the lesson reaches beyond this model: when planning hardware, size **capacity by total parameters** and **speed by active parameters**, then measure again on your own workload.

*Numbers come from the Qwen4-35B-A3B model card and the "Welcome Qwen 4" post on the Hugging Face blog, plus community benchmarks (Thomas Wilde Tech, Yotta Labs, Contabo, Notebookcheck). Numbers with only one source are marked as such.*
