# CLAUDE.md

本專案的 AI 規則統一寫在 AGENTS.md（Claude 與 Codex 共用同一份），請完整遵守：

@AGENTS.md

## Claude 專用補充

- OpenSpec 指令以 skill 形式提供：/openspec-explore、/openspec-propose、/openspec-update-change、/openspec-apply-change、/openspec-verify-change、/openspec-sync-specs、/openspec-archive-change。
- 需要執行長時間指令（例如 npm run dev）時，提醒使用者在內建終端機自行執行，不要讓它卡住對話。
