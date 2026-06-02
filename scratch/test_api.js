const axios = require("axios");

async function test() {
  try {
    await axios.post("http://localhost:5000/api/v1/download/info", {
      url: "https://youtube.com/shorts/mSlJlGTmc1E"
    });
    console.log("Success");
  } catch (err) {
    console.log("Error status:", err.response?.status);
    console.log("Error data:", err.response?.data);
  }
}
test();
