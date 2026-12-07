// Firebase 콘솔 › 프로젝트 설정 › 내 앱에서 복사한 값.
// null로 바꾸면 광장은 '미리보기 모드'(이 기기에만 저장)로 동작해요.
// 이 값들은 웹페이지에 공개돼도 괜찮아요. 보안은 firestore.rules가 지켜요.
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDT_tE0gLrtGl-ZCS0DbmOxdVkIThvIki0",
  authDomain: "mbti-all.firebaseapp.com",
  projectId: "mbti-all",
  storageBucket: "mbti-all.firebasestorage.app",
  messagingSenderId: "920965792909",
  appId: "1:920965792909:web:6419833de47cee56ae0ec4"
};

// 카카오·네이버 로그인 중계 서버 주소 (Cloudflare Worker). 비워 두면 구글 로그인만 보여요.
window.SOCIAL_AUTH_URL = "https://mbti-auth.rio-agua-cielo.workers.dev";

// 카카오톡 공유용 JavaScript 키(공개해도 되는 값). 비어 있으면 카카오 버튼은 휴대폰 공유창/링크 복사로 대신 동작
window.KAKAO_JS_KEY = "a4fea15bcb52d3a66d58eb09045a0f9a";
