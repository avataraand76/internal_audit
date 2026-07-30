// frontend/src/data/api.js
//////local host//////
let API_URL = "";

if (window.location.hostname === "localhost") {
  API_URL = "http://localhost:8081"; // localhost
} else if (window.location.hostname === "192.168.1.149") {
  API_URL = "http://192.168.1.149:8081"; // for mobile test
}
//////local host//////

//////VLH//////
// let API_URL = "https://sveffmachine.vietlonghung.com.vn/api/ksnb";
//////VLH//////

//////CT//////
// let API_URL = "https://serverksnb.congtien.com.vn";
//////CT//////

export default API_URL;
