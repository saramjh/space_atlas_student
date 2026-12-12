# Public feedback: approval and release checks

The homepage feedback section is omitted while `data/public-feedback.json` has no approved entries. This is intentional: no placeholder testimonials and no private email quotations.

Each new entry requires a review of the original provider correspondence and a **new, affirmative permission response** allowing the exact text, attribution, subject and placement. The consent's SHA-256 value in the public manifest is only a reference to a private approval record; it does not prove permission on its own.

Before editing the public manifest, the Space Atlas source owner must verify:

1. The original reviewer, exact quotation and material reviewed, including any later corrections or withdrawal.
2. The separate permission response authorizing the exact public quotation and preferred name, role and organisation, plus any optional reviewer website link. Keep the original email and any private evidence outside this public repository.
3. The approved scope is a **free Space Atlas learning resource** and the destination is the public homepage feedback section, not the separate teacher shop.
   Use materialPath "/" only when the original reply actually evaluates the free public site as a whole. Feedback about a specific printable or lesson must link to that actual learning page. Never broaden limited permission to homepage scope.
4. A private email quotation does not need a public source page. Set `reviewerUrl` to `null` unless the reviewer has agreed to a relevant HTTPS reviewer or organisation link. A provided link appears as "Reviewer website", not a purported public source of the private quotation. Verify the link and scope. A publisher listing, editorial acceptance or individual comment is not institutional certification or a paid-kit review.
5. The quote is encoded as UTF-8 and no unapproved contact details or provider message IDs appear in the public manifest.

Then add a reviewed item with these fields: `id`, `quote`, `attribution`, `reviewerUrl` (HTTPS URL or `null`), `materialPath`, and a `consent` object with `approved: true`, `quoteSha256`, `approvedAttribution`, `allowedPlacement`, `allowedMaterialPath`, `approvedReviewerUrl` (the same URL or `null`), and `privateEvidenceSha256`.

The builder checks the manifest and fails closed for missing consent metadata, mismatched quote hashes, attribution, placement, free-resource path, unapproved reviewer links or non-HTTPS reviewer links. **It cannot check Gmail or determine whether a permission response is genuine.** The source owner must perform that external evidence check before publication.

Run `python -X utf8 ci/test_public_feedback_consent.py`, rebuild and run the existing regression gates. Confirm the published section matches the approved scope and that revocations remove quotes. Never place the original email or private receipt in the built site.
