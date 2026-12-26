# Farsi Desktop Companion

**An experimental Persian-first voice and screen assistant for Windows.**

**دستیار صوتی و تصویری فارسی برای ویندوز — در حال توسعه**

Persian speakers remain underserved by desktop assistants combining natural voice, screen understanding and practical Windows interaction. Our goal is to make everyday computer tasks accessible through Persian speech rather than memorized English commands. This is a community adaptation, not a claim to be the first Persian assistant.

## What is being developed

This project builds on [Nus Companion](https://github.com/potlakai/nus-companion) by Pranav Desu. The Persian development snapshot includes:

- Streaming Persian speech to a configurable Gemini Live listener and translating requests into actionable commands.
- Fast local commands for frequent actions, application control and calculation.
- A configurable language-model helper for more complex requests and Persian replies.
- Experimental multi-step Windows accessibility interaction with guarded input, verification and cancellation.
- Read-only document discovery and local experience hints.
- Persian regression tests and simulated desktop task fixtures.

## Development status

Active experimental development, **not a production release**. This snapshot derives from upstream commit `5bcabb3` and local AI-assisted Persian development. It excludes credentials, private notes, local logs, device-specific scripts and real-environment test artifacts. The original authorship and license notices are preserved.

The Persian-specific automated suite passed **139 of 139 tests** on the Windows development machine. This is not evidence of broad adoption or a complete security/accessibility audit. Live voice latency, dialect coverage and real application compatibility still need wider testing.

## Run from source

Windows, Node.js and npm are required.

```sh
npm install
npm run setup:voice
npm run setup:embed
npm run start:companion
```

Run the Persian regression tests from the repository root (the runner discovers test files and returns a nonzero exit code on failure):

```sh
node scripts/test-persian.cjs
```

No separate verified Persian installer has been published here. The upstream installer is not an installer for this fork; see the [original README](docs/UPSTREAM-README.md) for inherited setup requirements.

## Configuration and privacy

The voice path uses an external Gemini Live service, and the model helper uses a configurable OpenAI-compatible endpoint. Use your own trusted provider and credentials. Configuration variables include `NUS_FA_KEY_FILE`, `NUS_FA_MODEL`, `NUS_FA_BRAIN_URL`, `NUS_FA_BRAIN_MODEL`, and `NUS_FA_BRAIN_KEY_FILE`. The inherited default model-helper endpoint is a third-party service, not the official OpenAI API. Review the endpoint and configure a trusted provider. Never commit credentials.

Depending on configuration and the task, audio, text, screen context or selected document content can be transmitted to external AI providers. The confirmation and sensitive-window guards are experimental, not a guarantee against mistakes. Do not use the assistant with sensitive documents, passwords, financial accounts or destructive operations. Review actions before granting access.

## Roadmap

- Improve dialect coverage, number recognition and latency.
- Extend reproducible accessibility and consent tests.
- Harden privacy controls, provider configuration and document boundaries.
- Improve Persian onboarding and prepare a testable Windows release.
- Prepare focused, independently testable upstream contributions.

Feedback and reproducible issues are welcome. Please use synthetic examples rather than personal information or API keys.

**Persian beta-test guide / راهنمای آزمایش فارسی:** [docs/BETA-TESTING.fa.md](docs/BETA-TESTING.fa.md) — prerequisites, safe manual scenarios, reproducible issue reporting, and an unfinished release-readiness checklist.

**Windows beta release readiness / آمادگی انتشار ویندوز:** [docs/WINDOWS-BETA-RELEASE.fa.md](docs/WINDOWS-BETA-RELEASE.fa.md) — known blockers and a read-only preflight. No verified installer is available yet.

## فارسی

هدف این پروژه کاهش فاصله میان دستیارهای هوش مصنوعی دسکتاپ و نیازهای کاربران فارسی‌زبان است، به‌خصوص ترکیب گفتار فارسی، شناخت صفحه و انجام کارهای واقعی در ویندوز. قابلیت‌ها هنوز آزمایشی‌اند و توسعه و آزمون آن‌ها ادامه دارد. نسخهٔ فعلی توسعه‌ای بر پروژهٔ متن‌باز Nus Companion است و اعتبار و مجوز سازندگان اصلی را حفظ می‌کند.

## License and attribution

Apache-2.0. See [LICENSE](LICENSE) and [THIRD-PARTY.md](THIRD-PARTY.md). Nus and the Knot are trademarks of their respective owner. This community adaptation is not an official Nus release.
