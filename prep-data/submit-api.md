# MyInvois Submit Documents (SDK page, read 27 Nov 2026)

`POST /api/v1.0/documentsubmissions/` · `Content-Type: application/json`

Request body: `{ "documents": [ { "format": "JSON" | "XML", "document": "<base64 of the document>", "documentHash": "<sha256 hex of the document>", "codeNumber": "INV12345" } ] }`
(The SDK page has a field table, not a literal example. This shape is assembled from that table.)

202 Accepted (validation continues asynchronously):
- `submissionUID`: 26 Latin alphanumeric symbols
- `acceptedDocuments[]`: `{ uuid (26 alphanumeric), invoiceCodeNumber }`
- `rejectedDocuments[]`: `{ invoiceCodeNumber, error }`

Limits: at most 5 MB per submission, 100 documents per submission and 300 KB per document. Recommended rate: 100 requests/min per Client ID. An identical payload within 10 minutes gets a 422 with `Retry-After`.

Open question: the page says "no restriction on the number of lines" but also mentions a "1,000 lines limitation" under minification.
