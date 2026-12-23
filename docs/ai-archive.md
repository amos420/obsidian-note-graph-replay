# AI Archive

[Download the sample vault](https://github.com/amos420/obsidian-note-graph-replay/releases/download/0.1.1/ai-papers.zip) and open the extracted folder as a vault in Obsidian. [Install Graph Search and Timeline](../README.md#installation) in that vault. Each of the 1,517 notes holds a paper title, publication year, DOI, OpenAlex identifier and references to other papers in the sample. The archive contains no abstracts, PDFs or plugin settings.

## Follow a citation

Open **Graph Search and Timeline: Open dashboard** and select **Publication year**. Type `"Attention Is All You Need"` in **All fields**. The 185 matches include [the paper itself](https://arxiv.org/abs/1706.03762) and 184 notes that cite it. Select the original paper. Under **Direct links**, open **Backlinks** to inspect the citing papers or **Outgoing** to see the four sources in the sample. These totals apply only to this archive.

## How we selected the papers

We searched titles in [OpenAlex Works](https://api.openalex.org/works) on 18 December 2026. We limited the results to articles, preprints, book chapters and conference papers with a DOI and a publication year between 2012 and 2025. We took the first two pages of 100 records per query in descending order of citation count. The first matching query determined the folder. OpenAlex releases its [metadata](https://openalex.org/) under CC0.

<details>
<summary>See the eight queries and final folder counts</summary>

| Folder | Notes | Title query |
| --- | ---: | --- |
| Language | 195 | `"language model" OR "language models" OR "BERT" OR "machine translation" OR "attention is all you need" OR "word representations" OR "question answering" OR "text generation"` |
| Vision | 192 | `"image recognition" OR "object detection" OR "image classification" OR "vision transformer" OR "semantic segmentation" OR "image segmentation" OR "imageNet" OR "deep residual learning"` |
| Generative Models | 194 | `"diffusion models" OR "generative adversarial" OR "image synthesis" OR "image generation" OR "variational auto" OR "denoising diffusion" OR "generative models" OR "image-to-image translation"` |
| Graph Learning | 196 | `"graph neural" OR "graph convolutional" OR "graph attention" OR "network embedding" OR "graph representation learning" OR "graph embeddings" OR "knowledge graph embedding"` |
| Reinforcement Learning | 196 | `"reinforcement learning" OR "policy gradient" OR "policy optimization" OR "multi-agent learning" OR "deep Q-networks" OR "actor-critic" OR "playing atari"` |
| Speech | 185 | `"speech recognition" OR "speech synthesis" OR "speaker verification" OR "audio classification" OR "speech enhancement" OR "text-to-speech" OR "wav2vec"` |
| Retrieval | 181 | `"recommender systems" OR "collaborative filtering" OR "sequential recommendation" OR "neural ranking" OR "dense retrieval" OR "dense passage retrieval" OR "recommendation models"` |
| Multimodal | 178 | `"vision-language" OR "image captioning" OR "visual question answering" OR "visual reasoning" OR "multimodal large language" OR "visual instruction tuning" OR "learning transferable visual" OR "image-text"` |

</details>

1. We matched records by OpenAlex ID, DOI or normalized title. For title matching, we applied NFKC, lowercased the text and kept only ASCII letters and digits. After removing duplicates, corrections, retractions, very short titles and obvious false positives such as drift diffusion models, 1,548 of 1,600 records remained. Versions with different titles can still occur.
2. We kept directed links from `referenced_works` when both endpoints were in the sample. We removed self-links and 217 pairs in which the cited version appeared later than the citing paper. Publication lag and merged records can cause these discrepancies.
3. We checked the references for three papers in the demonstration. [BERT](https://aclanthology.org/N19-1423.pdf#page=11) and [ViT](https://arxiv.org/pdf/2010.11929#page=12) cite the Transformer paper, but the matched IDs missed these two links. The snapshot marks both additions as `verified`. [DETR](https://arxiv.org/pdf/2005.12872#page=19) already had the link. We did not check every OpenAlex reference against a PDF.
4. We removed 31 papers with no links in the sample. The final graph contains 14,629 database links and two manually verified additions. Of the 14,631 links, 4,134 connect different folders. Obsidian computes backlinks from these links.

The sample favors highly cited, connected papers. Cluster sizes can differ from folder counts because Graph Search and Timeline also considers links. A line appears once both endpoints are visible. You cannot infer historical citation counts or field sizes from the animation.

<details>
<summary>Check the timeline by publication year</summary>

| Year | New papers | Total papers | Visible links |
| ---: | ---: | ---: | ---: |
| 2012 | 17 | 17 | 9 |
| 2013 | 31 | 48 | 36 |
| 2014 | 29 | 77 | 76 |
| 2015 | 53 | 130 | 197 |
| 2016 | 94 | 224 | 553 |
| 2017 | 161 | 385 | 1,611 |
| 2018 | 186 | 571 | 2,776 |
| 2019 | 194 | 765 | 4,338 |
| 2020 | 162 | 927 | 5,827 |
| 2021 | 146 | 1,073 | 7,489 |
| 2022 | 138 | 1,211 | 9,429 |
| 2023 | 140 | 1,351 | 11,739 |
| 2024 | 117 | 1,468 | 13,744 |
| 2025 | 49 | 1,517 | 14,631 |

</details>

## Rebuild the vault offline

Run `npm run papers` with Node.js 22.13 or later from the project root. The [generator](../examples/papers.cjs) reads a fixed [snapshot](../examples/papers.json) and stops if `AI Archive/` already exists. Long filenames are shortened. The original title stays in `paper_title` and the note body.

The [sample tests](../test/papers.test.cjs) check the generated notes, links, search results and timeline. A fresh API query may return different rankings or references.
