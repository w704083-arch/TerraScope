// script.js
const API_KEY = "9c928ee0dae5eb40a149066e041c40a5"; 

const map = L.map('map').setView([30.0444, 31.2357], 6); // Cairo default
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution:'© OpenStreetMap' }).addTo(map);

let marker;
let heatLayer;
let chart;

function getAQIClass(aqi){
  if(aqi<=50) return "good";
  if(aqi<=100) return "moderate";
  if(aqi<=150) return "usg";
  if(aqi<=200) return "unhealthy";
  if(aqi<=300) return "vunhealthy";
  return "hazardous";
}

async function fetchAQI(lat,lng){
  const response = await fetch(`https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lng}&appid=${API_KEY}`);
  if(!response.ok) throw new Error("API error");
  return response.json();
}

async function updateAQI(lat,lng){
  document.getElementById("info-content").innerHTML = `<div class="loader"></div>`;
  if(marker) marker.remove();
  marker = L.marker([lat,lng]).addTo(map).bindPopup("Loading AQI...").openPopup();
  try{
    const json = await fetchAQI(lat,lng);
    const dataRaw = json.list[0];
    const pm25 = dataRaw.components.pm2_5;
    const aqiRaw = dataRaw.main.aqi;
    let aqiValue, aqiCategory;
    switch(aqiRaw){
      case 1: aqiValue=25; aqiCategory="Good"; break;
      case 2: aqiValue=75; aqiCategory="Moderate"; break;
      case 3: aqiValue=125; aqiCategory="Unhealthy for Sensitive"; break;
      case 4: aqiValue=175; aqiCategory="Unhealthy"; break;
      case 5: aqiValue=300; aqiCategory="Very Unhealthy"; break;
    }
    const aqiClass = getAQIClass(aqiValue);
    const html = `<div class="card ${aqiClass}">
      <div class="aqi-value">${aqiValue}</div>
      <div class="category">${aqiCategory}</div>
      <p><strong>PM2.5:</strong> ${pm25.toFixed(2)}</p>
      ${aqiValue>100 ? '<p style="color:red;font-weight:bold;">⚠️ Health Alert!</p>' : ''}
    </div>`;
    document.getElementById("info-content").innerHTML = html;
    marker.setPopupContent(`<b style="color:${document.querySelector('.card.'+aqiClass).style.background}">AQI: ${aqiValue}</b> (${aqiCategory})`);
    await updateChart(lat,lng);
  }catch(err){
    document.getElementById("info-content").innerHTML = `<p style="color:red;">Error fetching data.</p>`;
    marker.setPopupContent("Failed to fetch AQI");
  }
}

async function updateChart(lat,lng){
  const end = Math.floor(Date.now()/1000);
  const start = end - 24*60*60;
  try{
    const response = await fetch(`https://api.openweathermap.org/data/2.5/air_pollution/history?lat=${lat}&lon=${lng}&start=${start}&end=${end}&appid=${API_KEY}`);
    if(!response.ok) return;
    const data = await response.json();
    const labels = data.list.map(d=> new Date(d.dt*1000).getHours()+':00');
    const aqiValues = data.list.map(d=>{
      switch(d.main.aqi){
        case 1: return 25;
        case 2: return 75;
        case 3: return 125;
        case 4: return 175;
        case 5: return 300;
      }
    });
    if(chart) chart.destroy();
    const ctx = document.getElementById("aqi-chart").getContext("2d");
    chart = new Chart(ctx,{
      type:'line',
      data:{
        labels:labels,
        datasets:[{
          label:"AQI Last 24h",
          data: aqiValues,
          borderColor:"rgba(231,76,60,1)",
          backgroundColor:"rgba(231,76,60,0.2)",
          fill:true
        }]
      },
      options:{ responsive:true, scales:{ y:{ beginAtZero:true, max:500 } } }
    });
  }catch(err){ console.log("Chart error",err); }
}

async function loadHeatmap(){
  const cities = [
    {lat:30.0444,lng:31.2357}, 
    {lat:31.2001,lng:29.9187},
    {lat:30.0131,lng:31.2089},
    {lat:31.1899,lng:29.9187}
  ];
  const points = [];
  for(const city of cities){
    try{
      const data = await fetchAQI(city.lat,city.lng);
      const aqiRaw = data.list[0].main.aqi;
      let val;
      switch(aqiRaw){ case 1: val=0.2; break; case 2: val=0.4; break; case 3: val=0.6; break; case 4: val=0.8; break; case 5: val=1; break; }
      points.push([city.lat,city.lng,val]);
    }catch{}
  }
  if(heatLayer) heatLayer.remove();
  heatLayer = L.heatLayer(points,{radius:25,blur:20,maxZoom:17}).addTo(map);
}

map.on('click',e=>updateAQI(e.latlng.lat,e.latlng.lng));
document.getElementById("loc-btn").addEventListener("click",()=>{
  if(navigator.geolocation){
    navigator.geolocation.getCurrentPosition(pos=>{
      updateAQI(pos.coords.latitude,pos.coords.longitude);
    },()=>alert("Failed to get location"));
  }else alert("Geolocation not supported");
});

loadHeatmap();
