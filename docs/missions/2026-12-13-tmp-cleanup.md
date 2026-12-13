# .tmp 임시 파일 정리
상태: 완료
부서: dev
라운드: 1/1
검수: -(브리프: 독립 검수 없음, 코드 검사만)
사람 결정: 0
총괄에게: `.tmp/` 1.120GB → 0.060GB(1,060MB 비움). 남은 권한 막힌 폴더 35곳(Codex 샌드박스 계정 소유)은 관리자 명령이 있어야 지워진다(아래 "남긴 것 (바)")
갱신: 2026-12-13 21:05

## 브리프
총괄(12-13 20:40), 사용자 12-13 "임시 폴더만 정리해줘". 바꿀 곳 `.tmp/` 안만. 남길 기준 (가) git 추적 (나) 기록·코드가 경로로 가리킴 (다) `.tmp/` 밖에 사본 없는 결과물 (라) 되돌리기용 백업 (마) 12-10 이후 바뀐 파일 (바) 지우다 실패. 예산 라운드 1, 40분, 워커 없음.

## 총괄 메모
- 2026-12-13 21:05 · 마감(close.py) .tmp 1.12→0.06GB(배포 검사 DB 사본 562MB·계획이 지우라고 한 수정 전 DB 272MB 등 1.06GB), 권한 막힌 Codex 폴더 35곳 남김 · 검사 총괄 재측정 0.060GB·파일 2,131·맨 위 72, ls-files 0, 커밋은 기록 1개 · 커밋 ff6c98d · 개입 0분 · 다시 시킨 0 · 라운드 1/1

## 라운드
### 1 (20:56–21:05)
- 시작 사실: `git status --short` = `?? .claude/` 한 줄. `git ls-files .tmp` = 0줄.
- 지우기 전(파이썬 os.walk, 읽을 수 있는 파일 크기 합): **1,120,117,402바이트(1.120GB), 파일 33,970개, 맨 위 항목 207개**. 12-10 이후 바뀐 파일 0(가장 새 것 11-23) → (마) 해당 없음.
- 가리킴 찾기: 이 PC에 `rg`가 없어(종료 127) `grep -rIn --exclude-dir={node_modules,.git,.tmp,worktrees,raw,derived,.venv,.next} -E "\.tmp[/\\]" .`로 찾음(67초, 204줄). 가리키는 맨 위 이름 67개. 루트 `knowledge/`·`dev/knowledge/`·`BOARD.md`·`PROJECTS.md`에는 이 `.tmp`를 가리키는 줄 0.
- 지우기: 스크래치 스크립트(계획 → 건조 실행 → `--apply`)로 202항목. 읽기 전용 표시만 풀고 다시 지움(권한·소유권은 건드리지 않음).
- 지운 뒤(같은 방법): **60,083,506바이트(0.060GB), 파일 2,131개, 맨 위 항목 72개**. 남긴 비율 5.4%(30% 미만이라 완료 기준 3 해당 없음).
- 완료 기준 1: 커밋 뒤 `git status --short` → `?? .claude/` 한 줄(시작과 같음), `git ls-files .tmp` → 0줄. 아래 "검사" 참고.

### 지운 것 (큰 순, 합 1,060.0MB · 202항목)
| 크기 | 항목 | 까닭 |
|---|---|---|
| 272.4MB | `public-before-case-refresh.sqlite` | 11-21 검색·색인 수정 전 공개판 DB 사본(라). 그 계획 `docs/plans/2026-11-21-search-index-fixes.md` Step 6-10이 마무리에 `rm`하라고 적었고, 임무는 완료·11-23 새 DB로 배포됨 |
| 561.9MB | `stagecheck/` 안 `detail.sqlite`·`detail-meta.sqlite`·`runtime/` | 11-23 배포 묶음 검사 때 조각을 풀어 둔 DB 사본 3벌. `services/math-assessment-api/data/*.gz.part-*`에서 다시 풀 수 있음 |
| 60.6MB | `vercel-stage/` | `npm run stage:vercel`이 만드는 배포 묶음. 데이터 조각 18개 sha256 = `services/math-assessment-api/data/` 원본과 같음, 스크립트는 git 추적 → 다시 만들 수 있음(배포 안내도 "다시 만든 뒤 배포") |
| 약 105MB | `n1/`·`n2/`·`n2b/` 안 `pt-lead*`·`pt-final` 등 | pytest `--basetemp` 임시 폴더. 기록이 가리키는 것은 노트·결과 파일이고 `pt-*`는 시험이 다시 만듦 |
| 16.0MB | `s4/` | 11-07 문서 파싱 캐시(해시 이름 JSON 25개). 가리킴 0, `data/raw`에서 다시 만듦 |
| 20.1MB | `physical-*.json` 5개 | 11-08 파싱 조사 캐시. 가리킴 0 |
| 8.1MB | `pipe-sample.json`(+`pipe-*` 3개) | 11-23 시험 표본. 가리킴 0 |
| 약 6MB | 나머지 가리킴 0인 맨 위 파일 약 150개 | 11-07~11-10 로그·stdout·조사 스크립트(`codex-s1x.log`, `astra-*-stdout.txt`, `inspect*.py`, `*_s4.py`, `s9-*.txt`, `w4-*`, `s13-*` 등) |
| 0 | `*-tests`·`*pytest*` 빈 폴더 중 지워진 것 | 시험이 `mkdir(parents=True)`로 다시 만듦(`test_gold_rules.py:33` 등) |

전체 목록(크기·경로): 지운 뒤 스크래치 `applied.txt`에 있었음(세션 임시 폴더라 남지 않음). 다시 확인하려면 위 기준으로 충분.

### 남긴 것 (합 60.1MB, 읽을 수 있는 것 기준)
| 크기 | 항목 | 기준 · 까닭 |
|---|---|---|
| 13.7MB | `s18/` | (나) `docs/missions/2026-11-10-s19-ai-gate.md` 등 24줄이 가리킴 |
| 7.4MB | `s11/` | (나) `docs/missions/2026-11-09-product-s11-s13.md` |
| 7.2MB | `n2/`(pt-* 뺀 나머지) | (나) `docs/missions/2026-11-10-n2-rules-parallel.md` 등 14줄 |
| 6.2MB | `s20/`(pytest 폴더 뺀 나머지) | (나) `docs/missions/2026-11-10-s20-ai-first.md` 등 34줄 |
| 5.3MB · 4.9MB · 3.4MB · 2.4MB | `s16pre/`·`s19/`·`s16/`·`s15/` | (나) 11-09~11-10 임무 기록·`docs/dev/`가 가리킴 |
| 3.7MB | `n1/`(pt-* 뺀 나머지) | (나) `docs/missions/2026-11-10-n1-nationwide-start.md` 등 15줄 |
| 2.0MB | `gold-v1/` | (라) 11-08 맹검 정답 일치·불일치 보고의 이전판(`data/gold/`의 지금 판과 sha 다름). 가리킴은 없지만 되돌리기용일 수 있어 판단 보류 → 남김 |
| 1.0MB · 0.9MB · 0.5MB · 0.1MB · 0.0MB | `m3/`·`n2b/`·`s12/`·`n3/`·`m2/` | (나) 각 임무 기록이 가리킴 |
| 0.1MB | `stagecheck/e2e.py`·`search.json`·`search.log` | (나) `docs/missions/2026-11-23-vercel-bundle-size.md:36`이 `e2e.py`를 근거로 가리킴 |
| 약 1MB | 맨 위 낱개 파일 37개(`codex-*-instructions.md`, `astra-review-*-request.md`, `gold-r{1,3}-fields-*.out`, `s8-survey2.json`, `recount-sources.md`, `verify_seal.py` 등) | (나) 11-09~11-11 임무 기록이 하나씩 가리킴 |
| 잴 수 없음 | 읽기도 막힌 폴더 35곳(`os.walk` onerror로 셈): 맨 위 11곳 `activity-context-tests`·`pytest-of-USER`·`pytest-s6d2b`·`s20-pytest-cache`(-codex)·`w5-ai-pytest-cache`·`w5-card-check-summary`·`w5-card-check-tests`(-final·-r2)·`w5-pytest-cache`, 안쪽 24곳 `n1/pt-w*`(7)·`n2/pt-w*`(7)·`n2b/pt-w10`·`s20/pytest`·`s20/pytest-cache`·`s20/pytest-temp/pytest-of-USER`·`c3/cache`·`c3/pytest`·`{s18-pytest-temp,s20-pytest,w2-tests,w4-model-select}/pytest-of-USER`. 그리고 이것을 품어 못 지운 빈 껍데기 5곳 `c3`·`s18-pytest-temp`·`s20-pytest`·`w2-tests`·`w4-model-select` | (바) PermissionError. Codex 샌드박스 계정이 만든 폴더라 이 계정이 읽지도 지우지도 못함. 권한 바꾸기는 범위 밖 |

## 검사
- 크기: `py -3 measure.py .tmp total` → 전 `total_bytes=1120117402 files=33970 top=207`, 뒤 `total_bytes=60083506 files=2131 top=72`.
- git: `git status --short` → `?? .claude/`(+커밋 전 이 기록 한 줄), `git ls-files .tmp | wc -l` → 0. 프로젝트 맨 위 `...tmps20-w5-*` 3곳 권한 경고는 시작 때부터 있던 것.

- 뒤늦은 보강 검사(다른 정리 임무 교훈): 코드의 `ROOT / ".tmp" / "x"` 꼴을 `grep -rIn --include=*.py ... '["'\'']\.tmp["'\'']'`로 찾음 → 7곳(`scripts/` 6, 기본값 sqlite 이름·`vercel-stage`). 그 sqlite 이름은 시작 때 `.tmp/`에 하나도 없었음(전 목록 대조 0) → 지운 것 중 영향 받은 것 없음.

## 결정
- 가리킴 규칙 (나)를 "기록이 근거로 가리키는 파일"로 읽고, 같은 폴더 안 pytest 임시 폴더(`pt-*`, `pytest*`)는 지움. 까닭: 기록은 노트·결과를 가리키고 `--basetemp`는 시험이 다시 만드는 작업 폴더. 되돌리기: 시험을 다시 돌리면 생김.
- 브리프가 지울 대상으로 짚은 `stagecheck`는 근거로 가리킨 작은 파일 3개만 남기고 DB 사본만 지움.
- `gold-v1`은 판단이 안 서서 남김(브리프 "판단이 안 서면 남기는 쪽").

## 백로그
- 권한 막힌 폴더 35곳 + 프로젝트 맨 위 `...tmps20-w5-*` 3곳: 관리자 PowerShell로 소유권을 가져온 뒤 지워야 함(사용자 몫, 총괄이 안내함).
- 테스트 코드 7곳이 `.tmp/` 아래를 작업 폴더로 씀. pytest `tmp_path`로 바꾸면 `.tmp`가 다시 쌓이지 않음(이번 범위 밖).
- 이 PC에 `rg`가 없음. 브리프 예시 명령은 `grep -rIn --exclude-dir=...`로 쓰는 게 맞음.

## 회고
① 정리 임무는 "가리킴"을 맨 위 이름으로만 거르면 pytest 임시 폴더가 든 큰 폴더가 통째 남는다. 가리킴 + 이름 규칙(`pt-*`, `pytest*`, `*-tests`)을 함께 써야 한다.
② 배포 묶음 같은 산출물은 원본과 sha256을 대 보면 "유일본인가"가 명령으로 판정된다.
③ (총괄용) 브리프의 `rg` 대안 명령은 이 PC에서 돌지 않았다(rg 없음). 브리프 예시 명령은 이 PC에서 한 번 돌려 본 것만 쓰면 좋다.
사용량: 부서장 혼자, 약 10분.
