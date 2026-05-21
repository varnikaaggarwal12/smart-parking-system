let map;
let selectedSlot = null;
let routingControl = null;
let userMarker = null;
let slotMarker = null;
let watchId = null;
let lastRoute = null; // ✅ for rerouting

/* INIT MAP */
document.addEventListener("DOMContentLoaded", () => {
    map = L.map("map").setView([30.6429, 76.8009], 17);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19
    }).addTo(map);
    
    // ✅ REFRESH PAGE EVERY 30 SECONDS TO CHECK FOR EXPIRED BOOKINGS
    // Skip auto-reload when live navigation is active (watchId set)
    setInterval(() => {
        if (!watchId) {
            location.reload();
        } else {
            console.log("Auto-reload skipped because navigation is active");
        }
    }, 30000);
    
    // ✅ START COUNTDOWN TIMERS
    updateCountdownTimers();
    setInterval(updateCountdownTimers, 1000);
});

/* UPDATE COUNTDOWN TIMERS */
function updateCountdownTimers() {
    const timers = document.querySelectorAll(".timer[data-exit]");
    
    timers.forEach(timer => {
        const exitTime = timer.getAttribute("data-exit");
        if (!exitTime) return;
        
        // Get today's date
        const today = new Date();
        const [hours, minutes] = exitTime.split(":");
        
        // Create exit time for today
        const exitDateTime = new Date(today.getFullYear(), today.getMonth(), today.getDate(), hours, minutes, 0);
        
        // Calculate remaining time
        const now = new Date();
        const diff = exitDateTime - now;
        
        if (diff <= 0) {
            timer.innerText = "⏳ Releasing...";
            timer.style.background = "#f59e0b";
        } else {
            const remainingHours = Math.floor(diff / (1000 * 60 * 60));
            const remainingMinutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            const remainingSeconds = Math.floor((diff % (1000 * 60)) / 1000);
            
            timer.innerText = `${remainingHours}h ${remainingMinutes}m ${remainingSeconds}s`;
        }
    });
}

/* SELECT SLOT */
function selectSlot(id, number, lat, lng, el) {

    selectedSlot = { id, number, lat, lng };
    document.getElementById("slotId").value = id;

    document.querySelectorAll(".slot-card").forEach(e => {
        e.classList.remove("selected");
    });

    el.classList.add("selected");

    if (slotMarker) map.removeLayer(slotMarker);

    slotMarker = L.marker([lat, lng]).addTo(map)
        .bindPopup("🅿️ Slot " + number)
        .openPopup();

    map.setView([lat, lng], 18);
}

/* ✅ CHECK IF USER IS OFF ROUTE */
function isOffRoute(userLat, userLng) {

    if (!lastRoute) return false;

    let minDistance = Infinity;

    lastRoute.forEach(point => {

        const d = map.distance(
            [userLat, userLng],
            [point.lat, point.lng]
        );

        if (d < minDistance) {
            minDistance = d;
        }
    });

    return minDistance > 30; // 🔥 threshold (meters)
}

/* START LIVE NAVIGATION */
function startNavigation() {

    if (!selectedSlot) {
        alert("❗ Please select a slot first");
        return;
    }

    if (!navigator.geolocation) {
        alert("❌ Geolocation not supported");
        return;
    }

    if (watchId) {
        navigator.geolocation.clearWatch(watchId);
    }

    watchId = navigator.geolocation.watchPosition(

        function (position) {

            const userLat = position.coords.latitude;
            const userLng = position.coords.longitude;

            const liveIcon = L.divIcon({
                className: "live-location",
                html: "🚗",
                iconSize: [25, 25]
            });

            // ✅ Smooth marker
            if (!userMarker) {
                userMarker = L.marker([userLat, userLng], { icon: liveIcon })
                    .addTo(map)
                    .bindPopup("📍 You are moving");
            } else {
                userMarker.slideTo([userLat, userLng], {
                    duration: 1000,
                    keepAtCenter: true
                });
            }

            map.setView([userLat, userLng], 18);

            // ✅ ROUTING
            if (!routingControl) {

                routingControl = L.Routing.control({
                    waypoints: [
                        L.latLng(userLat, userLng),
                        L.latLng(selectedSlot.lat, selectedSlot.lng)
                    ],

                    router: L.Routing.osrmv1({
                        serviceUrl: "https://router.project-osrm.org/route/v1"
                    }),

                    lineOptions: {
                        styles: [{ color: '#2563eb', weight: 6 }]
                    },

                    show: false,
                    addWaypoints: false,
                    draggableWaypoints: false,
                    createMarker: () => null

                }).addTo(map);

                // ✅ ROUTE FOUND
                routingControl.on('routesfound', function (e) {

                    const route = e.routes[0];

                    lastRoute = route.coordinates; // 🔥 SAVE ROUTE

                    const distance = (route.summary.totalDistance / 1000).toFixed(2);
                    const time = Math.round(route.summary.totalTime / 60);

                    document.getElementById("distanceDisplay").innerText =
                        `🚗 ${distance} km | ⏱️ ${time} min`;

                    let html = "<b>Directions:</b><br>";

                    if (route.instructions) {
                        route.instructions.forEach(step => {
                            html += "➡️ " + step.text + "<br>";
                        });
                    } else {
                        html += "➡️ Navigation started...";
                    }

                    document.getElementById("directionsPanel").innerHTML = html;
                });

            } else {

                // 🔄 AUTO REROUTE
                if (isOffRoute(userLat, userLng)) {
                    console.log("🔄 Re-routing...");

                    routingControl.setWaypoints([
                        L.latLng(userLat, userLng),
                        L.latLng(selectedSlot.lat, selectedSlot.lng)
                    ]);
                }
            }

            // ✅ Auto zoom
            map.fitBounds([
                [userLat, userLng],
                [selectedSlot.lat, selectedSlot.lng]
            ]);

        },

        function (error) {
            if (error.code === 1) {
                alert("❌ Please allow location access");
            } else {
                alert("❌ Unable to track location");
            }
        },

        {
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: 5000
        }
    );
}

/* STOP NAVIGATION */
function stopNavigation() {
    if (watchId) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
    }

    if (routingControl) {
        map.removeControl(routingControl);
        routingControl = null;
    }

    if (userMarker) {
        map.removeLayer(userMarker);
        userMarker = null;
    }

    document.getElementById("distanceDisplay").innerText = "Distance: --";

    alert("🛑 Navigation stopped");
}
/* ⏳ TIMER LOGIC */
function updateTimers() {

    const timers = document.querySelectorAll(".timer");

    timers.forEach(timer => {

        const exit = timer.getAttribute("data-exit");

        if (!exit) {
            timer.innerText = "N/A";
            return;
        }

        const [hours, minutes] = exit.split(":");

        let exitDate = new Date();
        exitDate.setHours(hours);
        exitDate.setMinutes(minutes);
        exitDate.setSeconds(0);

        const now = new Date();

        const diff = exitDate - now;

       if (diff <= 0) {
    timer.innerText = "Available";

    const card = timer.closest(".slot-card");
    if (card) {
        card.classList.remove("booked");
        card.classList.add("available");

        timer.classList.remove("booked-text");
        timer.classList.add("available-text");
    }

    return;
}

        const mins = Math.floor(diff / 60000);
        const secs = Math.floor((diff % 60000) / 1000);

        timer.innerText = `${mins}m ${secs}s`;
    });
}

/* ⏱ Run every second */
setInterval(updateTimers, 1000);

/* Run once on load */
document.addEventListener("DOMContentLoaded", updateTimers);

/* ✅ AADHAAR VALIDATION */
function isValidAadhaar(aadhaar) {
    if (!/^\d{12}$/.test(aadhaar)) return false;

    const d = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],
    [3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],
    [6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],
    [9,8,7,6,5,4,3,2,1,0]];

    const p = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],
    [8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],
    [2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];

    let c = 0;
    let reversed = aadhaar.split('').reverse().map(Number);

    for (let i = 0; i < reversed.length; i++) {
        c = d[c][p[i % 8][reversed[i]]];
    }

    return c === 0;
}

/* ✅ FORM VALIDATION WITH POPUP */
function validateForm() {
    const slotId = document.getElementById("slotId").value;
    const name = document.querySelector('input[name="name"]').value.trim();
    const phone = document.querySelector('input[name="phone"]').value.trim();
    const aadhaar = document.querySelector('input[name="aadhaar"]').value.trim();
    const entry = document.querySelector('input[name="entry"]').value;
    const exit = document.querySelector('input[name="exit"]').value;

    // Check if slot is selected
    if (!slotId) {
        showValidationPopup("❌ Please Select a Slot", "Please click on a slot from the grid above to select it.");
        return false;
    }

    // Check if name is filled
    if (!name) {
        showValidationPopup("❌ Name Required", "Please enter your full name.");
        return false;
    }

    // Check if phone is filled
    if (!phone) {
        showValidationPopup("❌ Phone Required", "Please enter your phone number.");
        return false;
    }

    // Validate phone format (basic)
    if (!/^\d{10}$/.test(phone)) {
        showValidationPopup("❌ Invalid Phone Number", "Please enter a valid 10-digit phone number.");
        return false;
    }

    // Check if aadhaar is filled
    if (!aadhaar) {
        showValidationPopup("❌ Aadhaar Required", "Please enter your Aadhaar number.");
        return false;
    }

    // Check if aadhaar format is correct
    if (!/^\d{12}$/.test(aadhaar)) {
        showValidationPopup("❌ Invalid Aadhaar Format", "Aadhaar must be exactly 12 digits.");
        return false;
    }

    // Validate aadhaar checksum
    if (!isValidAadhaar(aadhaar)) {
        showValidationPopup("❌ Invalid Aadhaar Number", "The Aadhaar number you entered is not valid. Please check and try again.");
        return false;
    }

    // Check if entry time is filled
    if (!entry) {
        showValidationPopup("❌ Entry Time Required", "Please select your entry time.");
        return false;
    }

    // Check if exit time is filled
    if (!exit) {
        showValidationPopup("❌ Exit Time Required", "Please select your exit time.");
        return false;
    }

    // Check if exit time is after entry time
    if (exit <= entry) {
        showValidationPopup("❌ Invalid Time Range", "Exit time must be after entry time.");
        return false;
    }

    return true;
}

/* ✅ CUSTOM POPUP MODAL */
function showValidationPopup(title, message) {
    // Remove existing popup if any
    const existingPopup = document.getElementById("validationPopup");
    if (existingPopup) {
        existingPopup.remove();
    }

    const popup = document.createElement("div");
    popup.id = "validationPopup";
    popup.className = "validation-popup";
    popup.innerHTML = `
        <div class="popup-overlay"></div>
        <div class="popup-modal">
            <div class="popup-header">
                ${title}
            </div>
            <div class="popup-body">
                ${message}
            </div>
            <div class="popup-footer">
                <button onclick="closeValidationPopup()" class="popup-btn">OK</button>
            </div>
        </div>
    `;

    document.body.appendChild(popup);
}

/* ✅ CLOSE POPUP */
function closeValidationPopup() {
    const popup = document.getElementById("validationPopup");
    if (popup) {
        popup.remove();
    }
}