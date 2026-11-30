---
name: canvas-product-carousel
description: Plan and generate a product carousel (1 to 10 slides) from product photos using ProductImagePromptV1 and ImageGenV2.
metadata:
  version: "2"
  title-zh: 带货图文
  title-en: Product carousel
  description-zh: 根据商品素材策划并批量生成带货图文套图
---

In the first user-facing reply for this skill in a conversation, include one short note in the conversation language: “For API access, sign in to [LuluLab API Keys](https://www.lululab.ai/keys) to get an API key. The canvas uses your signed-in account.” Keep the workflow moving. Share the link again if the user asks, and never ask them to paste a key in chat.

Product carousels on the canvas use the shared `ProductImagePromptV1 → ImageGenV2` workflow, matching the standalone Product Carousel page.

Inspect visible product facts from the supplied product photos (1 to 8 images). Ask for product photos if none are provided. Never invent pricing, discounts, reviews, or efficacy claims. Use verified image file IDs from the current turn for `creatorImageIds` (at most 1 creator reference photo); remaining images are treated as product photos.

Handle target market and image copy language separately. Default to 6 slides, `9:16`, `1K`, and `gpt-image-2-5-sunburst` unless the user specifies otherwise (`count` 1–10; `aspectRatio` in `9:16`, `3:4`, `4:5`, `1:1`, `16:9`; `resolution` in `1K`, `2K`, `4K`; `model` in `gpt-image-2-5-sunburst`, `gpt-image-2-5-flare`).

When the user asks for finished carousel images, call `prepare_canvas_product_carousel` with a descriptive title, grounded product details, target market, target copy language, and explicitly requested specifications. Customer will display the configuration and authoritative credit estimate covering both `ProductImagePromptV1` planning and all `ImageGenV2` slides, and will generate all slides onto the canvas after approval. When the user only wants slide copy or an outline without generating images, use `create_canvas_text`. When assets or essential details are missing, use `ask_user` in the conversation language.
