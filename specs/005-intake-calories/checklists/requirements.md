# Specification Quality Checklist: 食べたものを記録して摂取カロリーを把握する

**Purpose**: 計画(plan)に進む前に、仕様の完成度と品質を検証する
**Created**: 2026-12-06
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- **憲法との整合**: 本機能は憲法 v1.3.0 の改訂(2026-12-06)で非目標から外れた。
  改訂の条件である原則XI(記録の入力コストを最小に保つ)を FR-001・FR-002・FR-007 と
  SC-001 に落とし込み、原則VII(可視化は断定しない)を FR-009・FR-018〜FR-020 と SC-007・SC-008 に
  落とし込んでいる。
- **実装技術の扱い**: グラフの種類(円・折れ線)は利用者から見た表現として記述し、
  使用するライブラリには触れていない。保存先・デザイントークン・画面構成の仕組みは
  既存のものを使う前提を Assumptions に記録した。
- **[NEEDS CLARIFICATION] が0件の理由**: 入力方法(食材マスタからの選択と量)、グラフの対象
  (PFCは当日、総カロリーは期間切替)、差分の表示を利用者との会話で合意済み。
  それ以外の判断(食事区分・目標値・記録の修正方法・マスタの拡張)は、原則XI に照らした
  既定値として Assumptions に明記した。
- **範囲の境界**: 食材マスタの拡張、自由入力、食事区分、目標値、写真・バーコード・外部連携、
  消費カロリーの算出方法の変更は、いずれも範囲外として明記した。
