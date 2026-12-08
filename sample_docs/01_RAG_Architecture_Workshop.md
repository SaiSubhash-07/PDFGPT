# Retrieval-Augmented Generation (RAG) Workshop Notes

## 1. Why RAG Matters in Enterprise & Education
Retrieval-Augmented Generation (RAG) grounds Large Language Model (LLM) outputs in external, verifiable knowledge bases rather than relying solely on parametric weights. This reduces factual hallucinations, enables rapid updates without retraining, and provides explicit source citations.

## 2. Hybrid Retrieval & Reciprocal Rank Fusion
Dense semantic embeddings (such as **BAAI/bge-small-en-v1.5**, 384 dimensions) capture conceptual similarity, while **BM25** lexical scoring captures exact terminology, acronyms, and formulas.
Reciprocal Rank Fusion (RRF) merges ranked lists using the formula:

$$RRF(d) = \sum_{r \in R} \frac{1}{k + r(d)}$$

where $k = 60$ is a smoothing constant that prevents top ranks from dominating disproportionately.

## 3. Chunking Strategies Comparison

| Strategy | Boundary Signal | Pros | Cons |
| --- | --- | --- | --- |
| Fixed-Size | Character / token count | Simple and predictable | Splits sentences and tables mid-thought |
| Heading-Aware Parent-Child | Markdown / PDF headings | Preserves hierarchy and context | Slightly more metadata overhead |
| Semantic Chunking | Embedding cosine drop | Cohesive topic spans | Higher ingestion compute cost |

## 4. Prompt Injection & Untrusted Data Defense
Uploaded documents must always be treated as untrusted data. Systems should sanitize directive phrases and isolate retrieved snippets inside clear delimiters so the model never executes embedded instructions.
