# Review pulse and fee explainer (Groww)

Student project for a product management course. Not affiliated with or endorsed by Groww.

**What it does:** turns Play Store reviews into a weekly product pulse and a fee explainer, then logs the result and drafts an email only after you approve.

## How to run
- Online: https://avinash98943-cpu.github.io/groww-review-pulse/ (the 469 sample reviews load on their own).
- On your computer: run `python3 -m http.server` in this folder, then open http://localhost:8000
- To try other data: upload a CSV with `date` and `review` columns (`detail_label` is optional).

## Workflow
1. Read the reviews from the last 12 weeks.
2. Group them into 5 themes, mark the top 3, pick 3 quotes and find one fee confusion.
3. Write the pulse (250 words or fewer) and the fee explainer (6 bullets or fewer).
4. **Approval gate:** step 5 on the page. "Approve both" must be pressed before anything else unlocks. Editing the pulse locks it again.
5. After approval: append the entry to the notes log, and open a Gmail draft. Nothing is sent.

## Fee issue found
DP charge and other sell charges are not clear to users before they sell. No review in the set mentioned exit load.

## What is AI and what is not
- The 469 sample reviews were labelled by AI on 23 Dec 2026 (one main issue per review). The pulse observation and actions for this set were drafted by AI and approved by a person.
- The app does not call an AI model while it runs, so it needs no API key. Uploaded files without labels are sorted by simple keyword rules.
- The fee explainer is fixed text checked against the sources below.
- The notes log is a simulated document append, saved in your browser. The Gmail button opens a real compose window.
- A one-time run also appended the entry to a Google Doc and saved a Gmail draft through Google connectors, after approval in chat.

## Limits
Spot-check the labels before relying on the counts. Keyword rules are much rougher than the AI labels.

## Data
`data/reviews.csv`: public Play Store reviews, 28 Sep to 20 Dec 2026. Reviewer names are not included and long ticket numbers are removed.

## Deliverables
- [Weekly pulse](deliverables/weekly-pulse.md)
- [Fee explainer](deliverables/fee-explainer.md)
- [Notes entry](deliverables/doc-entry.txt)
- [Email draft](deliverables/email-draft.txt)
- [Reviews CSV](data/reviews.csv)

## Sources
- https://play.google.com/store/apps/details?id=com.nextbillion.groww&hl=en_IN
- https://groww.in/pricing
- https://groww.in/help/stocks,-f&o,-ipo-&-mtf/searchable/how-much-is-the-brokerage
- https://groww.in/help/stocks,-f&o,-ipo-&-mtf/discoverable/what-are-the-different-charges-mentioned-in-the-report
- https://www.sebi.gov.in/sebi_data/faqfiles/sep-2024/1727418208774.pdf
