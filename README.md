# MBTI 성격 유형 검사 · 모두의 MBTI

48문항(축마다 12문항, 정·역문항 반반, 7단계 응답)으로 16가지 유형과 성향별 퍼센트를 보여 주는 정적 웹페이지입니다.
같은 코드로 **웹 버전**(main 브랜치, omnicanvas.kr/mbti_all)과 **토스 미니앱 '모두의 MBTI'**(이 `apps-in-toss` 브랜치)를 만듭니다.

- `data.js`: 문항, 유형 설명, 궁합
- `app.js`: 채점, 결과 화면, 공유 이미지
- `style.css`: 디자인

공식 MBTI® 검사가 아닌 재미·참고용 검사입니다.

---

## 토스 미니앱 빌드 (apps-in-toss 브랜치)

### 토스 전용 파일

| 파일 | 하는 일 |
| --- | --- |
| `apps-in-toss.config.ts` | 미니앱 설정 (appName `modu-mbti`, 결과물 폴더 `dist`) |
| `build.mjs` | 웹 파일을 `dist/`로 모으고, 토스 SDK·Firebase를 묶음 |
| `src/toss.js` | 토스 연동 (토스 로그인, 공유 링크, 환경 확인) → `dist/vendor/toss.js` |
| `src/firebase.js` | Firebase SDK 묶음 → `dist/vendor/firebase.js` |
| `toss.css` | 토스 앱 안에서 쓰는 화면 조정 |
| `tools/fonts.py` | 손글씨 글꼴에서 앱에 쓰는 글자만 남김 |
| `tools/store/*.py` | 스토어 로고·스크린샷 만들기 |
| `auth-worker/` | 로그인 중계 서버 (Cloudflare Worker): 카카오·네이버·토스 로그인, 토스 연결 끊기 콜백, 모두의 생일 알림 발송, 관리자 통계 |

### 준비

```bash
npm install
pip install fonttools brotli   # tools/fonts.py 용
cp .env.example .env            # 값 채우기 (아래 '비밀 값' 참고)
```

### 빌드하고 올리기

```bash
npm run toss                     # dist/ 만들고 modu-mbti.ait 생성
# 앱인토스 콘솔 > 앱 출시 > 버전 등록하기 에서 .ait 업로드
# 또는 API 키로 바로 올리기:
AIT_API_KEY=... npx ait deploy -m "메모"
```

업로드한 뒤 콘솔에서 **테스트**(토스 앱으로 테스트 푸시) → **검토 요청하기** → 승인되면 **출시하기**.

### 로그인 서버 배포

```bash
cd auth-worker
CLOUDFLARE_API_TOKEN=... npx wrangler deploy
npx wrangler secret put FIREBASE_PRIVATE_KEY   # 비밀 값은 하나씩 이렇게 넣어요
```

`wrangler.toml`에는 비밀이 아닌 설정만 있어요. mTLS 인증서는 파일이 아니라 Cloudflare에 올린 **인증서 ID**만 적혀 있어요.

### 비밀 값 (저장소에 없음)

| 값 | 어디에 있나 | 예시 파일 |
| --- | --- | --- |
| 토스 mTLS 인증서(.crt/.key) | Cloudflare `mtls_certificates`에 올려 둠 (`wrangler mtls-certificate upload`) | — |
| Firebase 서비스 계정 키, 카카오·네이버 키, 토스 연결 끊기 Basic 값, 관리자 키 | Cloudflare Worker 비밀 값 (`wrangler secret put`) | `auth-worker/.dev.vars.example` |
| 앱인토스 콘솔 API 키, Cloudflare API 토큰 | 배포하는 사람 컴퓨터의 `.env` | `.env.example` |

`.gitignore`가 `.env`, `.dev.vars`, `*.pem`, `*.key`, `*.crt`, `mTLS_*.zip` 등을 막고 있어요.
`firebase-config.js`의 Firebase 웹 키는 공개용 값이라 올라가 있어도 괜찮아요 (보안은 `firestore.rules`가 지킴).
