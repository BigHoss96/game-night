# Where the art comes from
- Everything in `art/looks`, `art/store` and `art/b`: generated with Google Gemini (gemini-3-pro-image), Jan 1, 2027. Prompts are in `art/queue.json`.
- Everything in `v1/img`: made from `art/b` by `python3 art/compose.py`, which combines two drawings into the building, enlarges its signs, and sizes the files for the web. Re-run it after changing a picture.
- `v1/fonts`: Stardos Stencil and Bricolage Grotesque, SIL Open Font License (license files alongside).
