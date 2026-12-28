# Labeling Policy

Rule: if a value is estimated, AI-written, or unconfirmed, the UI must say so.
These labels live in one place: `backend/app/core/labels.py` and the frontend
`ApproximateLabel` component.

| Label | When to use | Example text |
|-------|-------------|--------------|
| APPROXIMATE | Bortle class from the light-pollution raster | "Bortle 6 (approximate)" |
| AI_WRITTEN | Any story summary or draft text written by an LLM | "AI-written summary" |
| UNVETTED | Lab candidates from our own screening | "Candidate, unvetted" |
| REVIEWED | Concept pages a human checked against sources | "Reviewed against NASA/ESA sources" |

## Rules

1. Every story and concept page shows its source link(s).
2. "Known vs. speculated" boxes are AI-generated, so they carry the AI label.
3. The agent may state sky facts only from tool results.
4. Never present a Lab detection as a discovery. Cross-match with the TOI list
   and say "already known" or "probably a false positive".