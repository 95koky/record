// 임대인 웹 런타임 설정(게이트웨이가 /runtime-env.js 로 제공). 브라우저에 보이는 파일이므로 비밀값을 넣지 않음.
// RECORD_HOST·DELIVERY_HOST 가 빈 값이면 같은 출처의 /api 로 호출함.
window.__runtime_config__ = {
  APP_ENV: "production",
  API_GROUP: "/api",
  API_MODE: "server",
  RECORD_HOST: "",
  DELIVERY_HOST: "",
  KAKAO_CLIENT_ID: "",
  KAKAO_APP_REDIRECT_URI: "https://15-165-159-58.nip.io/app/kakao-callback",
  INQUIRY_CONTACT: ""
};
