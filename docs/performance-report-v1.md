# Native performance report — v1 JSON contract

Import from an individual completed lesson in the admin calendar after enabling the Signature 2027 preview. Use **Save draft** and **Student preview**, then **Publish**. PDF reports continue to exist independently. For group classes, each student has their own lesson identifier and report.

## Claude skill contract
Generate a UTF-8 JSON file with plain text (no HTML) and schema_version 1. Include student (exact name or first name) or student_id, and date (YYYY-MM-DD) or lesson_id, for the import recipient check. Prefer both exact IDs if supplied. The following uses fictional content and illustrative unit numbers; the actual catalogue supplied to Claude must be verified.

```json
{
  "schema_version": 1,
  "student": "Example Student",
  "date": "2027-01-12",
  "highlight": "Good progress using complete sentences.",
  "review": [
    {
      "mode":"topic",
      "topic":"Simple past affirmative",
      "explanation":"Use the past form of the verb for completed actions.",
      "examples":["I went to class yesterday."],
      "units":[]
    }
  ],
  "vocabulary":[{"term":"compelling","definition":"Very convincing or interesting.","example":"She made a compelling argument."}],
  "pronunciation":[{"word":"worked","hint":"The ending sounds like /t/.","ipa":"/wɜːrkt/"}],
  "assessment":{"Communication":4,"Accuracy":3,"Vocabulary":5,"Listening":4},
  "next_step":"Practice using irregular past-tense verbs.",
  "homework":[],
  "manual_homework":"",
  "writing":{"prompt":"Describe a memorable day.","instruction":"Use the simple past.","word_of_day":""}
}
```

- Maximum two review points, three vocabulary words, two pronunciation items, two homework units. Keep text concise.
- Scores: 1 Needs support; 2 Emerging; 3 Developing; 4 Consistent; 5 Strong; null Not assessed. No invented score. Legacy Speaking and Grammar can map to Communication and Accuracy.
- Highlight always appears and MUST contain an explicit compliment directed at the student. Use a specific teacher observation when available; otherwise praise the strongest assessed skill(s), or consistent/strong performance across all four skills when tied at 4/5. If evidence is limited or no scores are available, use a general compliment for practising English in the completed class. Never invent a student achievement or use only motivational advice. Vary wording naturally; examples are illustrative, not reusable templates. Avoid repeating prior compliments when prior reports are supplied.
- A correction requires mode "correction", topic, original, correction and explanation. A topic review uses mode "topic", explanation, and optional examples (illustrations, not attributed to the student).
- Units are objects like {"unit":"1.1"}; include the same catalogue unit in the applicable review's units and the homework array. Use the official unit code (not guesswork); the portal resolves it to the actual material ID. If no reliable match, leave the arrays empty or use an explicit teacher-provided custom assignment. Never invent a unit. No homework displays the explicit empty-state message.
- Writing may be null. If present, the portal can determine the Word of the Day from the lesson date. Submissions go to the existing correction queue and email, with the original prompt and lesson captured by the database.
- Import does not publish. Teacher may edit all report fields, save a draft, or write the report manually with no Claude input.

## Rollout
1. Review the migration, apply to a non-production database, confirm existing policies/functions and test admin, student A, student B and password-change-required sessions. No production SQL was applied by this change.
2. Deploy the branch preview. Enable the 2027 visual identity preview and publish only to the teacher test profile; check both views, grammar link and writing queue. Real publication is gated by global 2027 activation.
3. Confirm actual grammar catalogue and update the Claude skill to generate the contract above. Test missing/ambiguous units, no review, no homework, generic highlight, and manual fallback.
4. Deploy only upon approval. Keep legacy PDFs and resources accessible.

Run `node --test tests/performance-report.test.cjs` locally.
