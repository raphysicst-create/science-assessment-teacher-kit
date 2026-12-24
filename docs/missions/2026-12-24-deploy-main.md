# main 새 커밋 4개 운영 배포
상태: 진행
부서: dev
라운드: 1/2
검수: -
사람 결정: 0
총괄에게: -
갱신: 2026-12-24 13:59

## 브리프
총괄(12-24), 사용자 12-24 "새 버젼 vercel에 푸쉬해줘". 791bfb0 → 4b184a7(커밋 4개)을 받아 시험하고 Vercel `science-assessment-teacher-kit` 운영에 올려 공개 주소에서 확인한다.
북극성 연결: 검색창·비교함·휴대폰 화면·오류 수정이 운영에 올라가 교사가 실제로 쓴다.

완료 기준
1. ff 병합 뒤 HEAD = 4b184a7, 의존성 설치 뒤 `npm run test` 종료 0.
2. `npm run stage:vercel` < 100,000,000바이트, 공개 사례 11,835·공개 카드 30,461 그대로, 저장소 밖 묶음 복사본만으로 띄운 웹·API 주요 경로 모두 200.
3. 묶음 복사본에서 `vercel deploy --prod --yes` → READY, 운영 주소가 새 배포, Vercel Git 연결 없음 그대로.
4. 운영: 페이지 9개·API 경로 모두 200, 공개 숫자 같음, 검색 결과 나옴, 비교함 2개 비교, 채점기준 표 상세 1건, 390px 가로 넘침 0, 콘솔 오류 0, 배포 뒤 5분 5xx 0.
예산: 라운드 2 · 90분 · 운영 배포 ≤2회 · Codex 0 · 유료 0. 실패 시 dpl_EUFX6yYGVokwezJEWm3q6EcyWUSW로 롤백.

## 총괄 메모

## 라운드
### 1
- 시작 13:59. `git merge --ff-only origin/main` → HEAD 4b184a7. 배포 DB 조각 15개·manifest·science_axes.json은 11-23 것 그대로 있음(`services/math-assessment-api/data/`).

## 결정
- 기록 커밋을 병합 뒤에 함(먼저 커밋하면 ff-only가 막힘).

## 백로그

## 회고
