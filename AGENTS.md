# Development

Use Node 22.13+, npm and Git. Run `npm ci --ignore-scripts` and `npm test`. Before publication run `npm run clean-install` and review the staged tree. Do not commit host configs, model transcripts or local paths. Tests use fake workers. Keep both README files and the security boundaries in sync with runtime behavior.
