# 중학교 과학 수행평가 아카이브

중학교 과학 교사가 단원(2022 개정)과 활동으로 수행평가 사례를 찾고 원문 근거를 확인하는 웹앱. 화면은 Next.js, API는 FastAPI + SQLite(읽기 전용). 공개본: https://science-assessment-teacher-kit.vercel.app
폴더·패키지·환경 변수에 남은 `math-assessment`는 옛 이름을 일부러 둔 것이다. 바꾸지 않는다.

## 폴더
- `apps/math-assessment-web/app/` 화면(고치는 곳). 첫 화면 `page.tsx`, 단원·활동별 목록 `references/`(검색창은 `ReferenceExplorer.tsx`, 카드는 `ReferenceCard.tsx`), 전체 사례 목록 `cases/`(검색창은 `CasesExplorer.tsx`), 비교함 `compare/`, 사이트 이름·주소·자료 날짜 `lib/site.ts`. 시험은 `apps/math-assessment-web/tests/`
- `services/math-assessment-api/app/` API(고치는 곳). 시험은 `services/math-assessment-api/tests/`
- `scripts/` 원문 수집·추출·분류·감사·DB 만들기. 대부분 실제 자료가 있어야 돈다
- `data/reference/` 단원·활동 분류 기준. 뜻은 `docs/science_activity_definitions.md`에 있고 둘을 함께 고친다
- `docs/` 날짜가 붙은 글과 `docs/missions/`는 만들 때의 기록이다. 고치지 않는다. 거기 적힌 명령과 숫자는 그때 것이다
- 도구가 만드는 것(손으로 고치지 않음): `pnpm-lock.yaml`, `apps/math-assessment-web/next-env.d.ts`, `data/demo/`

## 준비 (저장소 맨 위에서)
Node 24 이상, pnpm 11, Python 3.12 이상. 클라우드의 기본 Node는 22라서 첫 줄이 필요하다. 명령을 따로따로 치면 PATH가 이어지지 않으니 `npm`·`npx`·`node` 앞에 매번 붙인다.
```bash
export PATH=/opt/node24/bin:$PATH && node -v        # v24 이상
npx --yes pnpm@11.9.0 install --frozen-lockfile     # Done in …
python3 -m venv .venv
.venv/bin/python -m pip install -r services/math-assessment-api/requirements-dev.txt PyMuPDF==1.28.0
.venv/bin/python -m scripts.build_math_assessment_demo   # "item_count":4,"case_count":2
```
윈도우: 첫 줄은 빼고, `python3` 대신 `py -3.12`, `.venv/bin/python` 대신 `.venv/Scripts/python.exe`. 복제는 `git clone -c core.autocrlf=false …`로 한다(줄바꿈이 CRLF로 바뀌면 API 시험 5개가 더 실패한다).

## 고친 뒤 검사
| 고친 곳 | 명령 | 나와야 하는 줄 |
| --- | --- | --- |
| 화면 | `npm run test:web` | `Tests  107 passed (107)` |
| 화면 | `npm run lint:web` | 오류 줄 없이 종료 0 |
| 화면 | `npm run build` | `Protection artifacts removed: …` |
| API·`scripts/`·`data/reference/` | `npm run test:api -- -k "not real_input_locator and not fresh6_cli and not saved_77_task and not isolation_and_blind_guards"` | `2927 passed, 33 skipped, 5 deselected`(5분 안팎) |
| API | `npm run lint:api` | `All checks passed!` |
| 무엇이든 | `npm run test:boundary` | `제품 경계 확인 완료: …` |

시험을 더하거나 빼면 숫자는 달라진다. `failed`가 0이면 된다. 화면 문구를 바꾸면 그 문구를 찾는 시험도 같이 고친다.
`tests/references.test.tsx`의 '검색은 제출할 때만 요청하고…' 하나는 코드를 고치지 않아도 가끔 실패한다(11번에 3번). 그것만 실패하면 한 번 더 돌린다. 되풀이해서 실패하면 진짜 실패로 본다.
눈으로 볼 때는 가상 자료로 띄운다(준비되는 데 15초쯤). 화면 http://127.0.0.1:3100, API http://127.0.0.1:8010
```bash
MATH_ASSESSMENT_PUBLISH_DB=data/demo/demo.sqlite MATH_ASSESSMENT_DETAIL_DB=data/demo/demo.sqlite npm run dev
```
- 목록은 `/references?unit=03`처럼 단원을 골라서 연다. 단원이나 활동을 고르지 않은 `/references`는 가상 자료에서 오류 화면이 뜬다(단원과 활동이 모두 빈 카드 때문이고, 고친 것 탓이 아니다).
- `npm run dev`와 `npm run build`는 `apps/math-assessment-web/next-env.d.ts`를 바꾸고, `npm run dev`는 같은 폴더에 `AGENTS.md`를 새로 만든다. 둘 다 커밋하지 않는다.

## 지켜야 할 것
- 성취기준 연결과 활동 분류는 제안만 한다. 확정은 사용자(교사)가 한다. 화면의 '자동 분류(참고)' 표시를 지우지 않는다.
- 공개 범위는 `docs/SOURCE_POLICY.md`를 따른다. 원문 첨부파일, 다른 교과 구간, 학생을 알아볼 수 있는 정보, 학교별 점수·순위를 화면이나 git에 넣지 않는다.
- 원작의 MIT 표시(`LICENSE`, `apps/math-assessment-web/LICENSE`, README 끝, 화면 바닥글)를 지우지 않는다.
- `lib/site.ts`의 `DATA_UPDATED_ON`은 공개 자료를 새로 만들어 배포할 때만 고친다.
- 비밀 값·메일 주소를 커밋하지 않는다. 검사가 실패하면 검사를 느슨하게 고쳐 넘기지 않는다.

## GitHub와 배포
GitHub에 올려도, `main`에 합쳐도 공개 사이트는 바뀌지 않는다(Vercel과 이어져 있지 않다). 클라우드에서는 새 가지에 올리고 합칠지는 사용자가 정한다. `main`에 바로 올리는 것도 막히지 않으니 조심한다. 배포는 사용자 승인을 받아, 실제 자료가 있는 사용자의 컴퓨터에서만 한다.

## 클라우드에서 못 하는 것
- **실제 사례 보기**: 실제 DB(`data/publish/`)와 원문(`data/raw/`)은 git에 없다. 보이는 것은 가상 중학교 2곳의 사례 2개·항목 4개뿐이다. 실제 자료에서 어떻게 보이는지는 확인하지 못했다고 말한다. 정답 자료도 여기 없다. 찾거나 만들지 않는다.
- **배포와 자료 묶기**: `npm run deploy:prepare`·`package:vercel`·`stage:vercel`·`audit:data`·`audit:renderer`는 실제 DB가 있어야 한다. Vercel 로그인도 없다. 고친 것을 가지에 올리고 사용자에게 넘긴다.
- **조건 없는 `npm run test:api`와 `npm run verify`**: 시험 5개가 실패한다. 셋은 git에 없는 `data/derived/`를 읽고, 하나는 윈도우 줄바꿈으로 잰 파일 지문을 쓰고, 하나는 저장소가 사용자 컴퓨터의 작업 폴더 안에 있다고 본다. 그래서 위 표의 `-k`로 뺀다.
- **공개 주소 열기**: 기본 네트워크 설정에서 막힐 수 있다. 막히면 사용자에게 봐 달라고 한다.
- 이 글의 명령은 윈도우에서 돌려 확인했고 리눅스에서는 아직 돌려 보지 못했다. 다르게 나오면 나온 그대로 알리고 이 글을 고친다.
