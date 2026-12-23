# Margaret: design note

**Design choices.** React and Tailwind front end; FastAPI back end holding each session's history. One Gemini Flash model transcribes speech and plays Margaret; Gemini TTS voices her. A turn-based pipeline (not a live audio stream) gives a checkable transcript and lets safety checks run before anything is spoken. A fixed fact sheet limits invented details. The model labels each student turn respectful, neutral or forceful; code, not the model, then moves a comfort score that shapes Margaret's next reply. Distress is checked twice (phrase list and model) and ends the role-play. Feedback must quote the student.

**Limitations.** Invented details and misjudged tone are reduced, not eliminated. Distress detection reads words only, not voice, and can miss or over-trigger. Several sequential API calls make replies slow. Sessions are saved in a local SQLite file, with no login or separate trainer accounts. Not clinically validated. Free-tier API data may be used by Google, so no real personal or resident information should be spoken.

**Cost per session (estimate, about 10 turns, paid tier).** Assumes about 16,000 input and 4,200 output tokens for the Flash model and 80 seconds of generated speech: about US$0.05 at prices to 31 December 2026, about US$0.09 from January 2027. The app shows a measured estimate after each session.

**Next steps.** Test with care trainers and students; stream audio for faster replies; add trainer accounts and consent for stored sessions; add more scenarios; build a test set for tone and distress detection.
