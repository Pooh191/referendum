import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getFirestore, collection, onSnapshot, query, orderBy, doc, getDoc, setDoc, deleteDoc, getDocs } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-firestore.js";

// TODO: Replace with your app's Firebase project configuration
const firebaseConfig = {
    apiKey: "AIzaSyA3p6gzKGztYVcKUKZELWqBvLyIbtfTwhQ",
    authDomain: "referendum-45873.firebaseapp.com",
    projectId: "referendum-45873",
    storageBucket: "referendum-45873.firebasestorage.app",
    messagingSenderId: "1056026819137",
    appId: "1:1056026819137:web:adc7256954fc43618aa4c0",
    measurementId: "G-CYEEXZP0XK"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Simple Hardcoded Admin Password for UI demo (In production, use Firebase Auth)
const ADMIN_SECRET_KEY = "admin123";

let voteChartInstance = null;
let unsubscribeVotes = null;
let unsubscribeSettings = null;

document.addEventListener("DOMContentLoaded", () => {
    const loginSection = document.getElementById("loginSection");
    const dashboardSection = document.getElementById("dashboardSection");
    const adminLoginForm = document.getElementById("adminLoginForm");
    const logoutBtn = document.getElementById("logoutBtn");

    // New UI Elements
    const editEligibleBtn = document.getElementById("editEligibleBtn");
    const resetDataBtn = document.getElementById("resetDataBtn");
    const totalEligibleDisplay = document.getElementById("totalEligibleDisplay");
    const totalVotesCastDisplay = document.getElementById("totalVotesCastDisplay");

    if (!loginSection || !dashboardSection) return; // Prevent errors on index.html

    // Check if session exists (simple simulation)
    if (sessionStorage.getItem("isAdminLoggedIn") === "true") {
        showDashboard();
    }

    if (adminLoginForm) {
        adminLoginForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const secret = document.getElementById("adminSecret").value;

            if (secret === ADMIN_SECRET_KEY) {
                Swal.fire({
                    icon: 'success',
                    title: 'เข้าสู่ระบบสำเร็จ',
                    timer: 1500,
                    showConfirmButton: false
                }).then(() => {
                    sessionStorage.setItem("isAdminLoggedIn", "true");
                    showDashboard();
                });
            } else {
                Swal.fire({
                    icon: 'error',
                    title: 'รหัสผ่านไม่ถูกต้อง',
                    confirmButtonColor: '#dc3545'
                });
            }
        });
    }

    if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
            sessionStorage.removeItem("isAdminLoggedIn");
            if (unsubscribeVotes) unsubscribeVotes(); // stop listening to db
            if (unsubscribeSettings) unsubscribeSettings(); // stop listening settings

            loginSection.style.display = "block";
            dashboardSection.style.display = "none";
            document.getElementById("adminSecret").value = '';
        });
    }

    if (editEligibleBtn) {
        editEligibleBtn.addEventListener("click", async () => {
            const currentVal = totalEligibleDisplay.innerText;
            const { value: newCount } = await Swal.fire({
                title: 'แก้ไขจำนวนผู้มีสิทธิ์ลงคะแนน',
                input: 'number',
                inputLabel: 'ระบุตัวเลขจำนวนเต็ม',
                inputValue: currentVal,
                showCancelButton: true,
                confirmButtonColor: '#0A3273',
                cancelButtonText: 'ยกเลิก',
                inputValidator: (value) => {
                    if (!value || value < 0) {
                        return 'กรุณาระบุจำนวนที่ถูกต้อง!'
                    }
                }
            });

            if (newCount) {
                try {
                    const settingsDocRef = doc(db, "settings", "eligible_voters");
                    await setDoc(settingsDocRef, { count: parseInt(newCount) });
                    Swal.fire({
                        icon: 'success',
                        title: 'บันทึกสำเร็จ!',
                        timer: 1500,
                        showConfirmButton: false
                    });
                } catch (error) {
                    Swal.fire('เกิดข้อผิดพลาด', 'ไม่สามารถบันทึกข้อมูลได้ ตรวจสอบสิทธิ์และฐานข้อมูล', 'error');
                    console.error(error);
                }
            }
        });
    }

    if (resetDataBtn) {
        resetDataBtn.addEventListener("click", async () => {
            const confirmClear = await Swal.fire({
                title: 'ยืนยันการลบข้อมูล?',
                html: '<span class="text-danger">การกระทำนี้จะลบประวัติการโหวตทั้งหมด และไม่สามารถกู้คืนได้</span>',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#dc3545',
                cancelButtonColor: '#adb5bd',
                confirmButtonText: 'ใช่, ฉันต้องการลบ!',
                cancelButtonText: 'ยกเลิก',
                reverseButtons: true
            });

            if (confirmClear.isConfirmed) {
                Swal.fire({
                    title: 'กำลังเคลียร์ข้อมูล...',
                    allowOutsideClick: false,
                    didOpen: () => Swal.showLoading()
                });

                try {
                    const allVotesSnapshot = await getDocs(collection(db, "votes"));
                    const deletePromises = [];
                    allVotesSnapshot.forEach((document) => {
                        deletePromises.push(deleteDoc(doc(db, "votes", document.id)));
                    });
                    await Promise.all(deletePromises);
                    Swal.fire({
                        icon: 'success',
                        title: 'ลบสำเร็จ!',
                        text: 'ข้อมูลระบบโหวตเริ่มใหม่อีกครั้ง',
                    });
                } catch (error) {
                    console.error("Error wiping doc: ", error);
                    Swal.fire('เกิดข้อผิดพลาด', 'ไม่สามารถลบข้อมูลได้ หรือไม่มีสิทธิ์ลบข้อมูล', 'error');
                }
            }
        });
    }

    function showDashboard() {
        loginSection.style.display = "none";
        dashboardSection.style.display = "block";
        initDashboard();
    }

    function initDashboard() {
        if (firebaseConfig.apiKey === "YOUR_API_KEY") {
            Swal.fire({
                icon: 'warning',
                title: 'ยังไม่ได้เชื่อมต่อ Firebase',
                text: 'กรุณานำ Firebase Config ของคุณมาใส่ในไฟล์ admin.js',
            });
            return;
        }

        const q = query(collection(db, "votes"), orderBy("timestamp", "desc"));

        // Listen to real-time updates
        unsubscribeVotes = onSnapshot(q, (snapshot) => {
            let approveCount = 0;
            let disapproveCount = 0;
            let abstainCount = 0;

            const recentVotesList = document.getElementById("recentVotesList");
            recentVotesList.innerHTML = ''; // Clear list

            if (snapshot.empty) {
                recentVotesList.innerHTML = '<li class="list-group-item text-muted text-center py-4 border-0">ยังไม่มีผู้ลงมติ</li>';
            }

            let count = 0;
            const maxRecentItems = 12;

            snapshot.forEach((doc) => {
                const data = doc.data();

                // Tally votes
                if (data.vote_status === "Approve") approveCount++;
                else if (data.vote_status === "Disapprove") disapproveCount++;
                else if (data.vote_status === "Abstain") abstainCount++;

                // Append to recent list
                if (count < maxRecentItems) {
                    let badgeClass = "";
                    let displayStatus = "";
                    if (data.vote_status === "Approve") { badgeClass = "bg-success"; displayStatus = "เห็นชอบ" }
                    if (data.vote_status === "Disapprove") { badgeClass = "bg-danger"; displayStatus = "ไม่เห็นชอบ" }
                    if (data.vote_status === "Abstain") { badgeClass = "bg-secondary"; displayStatus = "งดออกเสียง" }

                    const dateString = data.timestamp ? data.timestamp.toDate().toLocaleString('th-TH') : "เพิ่งลงคะแนน...";
                    const voterNameDisplay = data.voter_id ? data.voter_id : "ผู้ลงมติลับ (ไม่เปิดเผยตัวตน)";

                    recentVotesList.innerHTML += `
                        <li class="list-group-item d-flex justify-content-between align-items-start py-3 bg-transparent">
                            <div class="ms-2 me-auto">
                                <div class="fw-bold text-dark"><i class="bi bi-incognito text-secondary me-2"></i>${voterNameDisplay}</div>
                                <small class="text-muted" style="font-size: 0.8rem;"><i class="bi bi-clock me-1"></i>${dateString}</small>
                            </div>
                            <span class="badge ${badgeClass} rounded-pill fs-6 px-3 shadow-sm">${displayStatus}</span>
                        </li>
                    `;
                    count++;
                }
            }, (error) => {
                console.error("Error listening to votes:", error);

                if (error.code === 'permission-denied') {
                    Swal.fire({
                        icon: 'error',
                        title: 'ไม่มีสิทธิ์เข้าถึงข้อมูล',
                        text: 'ไม่สามารถอ่านข้อมูลผลการลงมติได้ กรุณาตรวจสอบ Firebase Security Rules (ไม่อนุญาตให้อ่านข้อมูลโดยไม่ใช้ Rules ที่ถูกต้อง)',
                        confirmButtonColor: '#dc3545'
                    });
                }
            });

            // Update UI Counters
            document.getElementById("countApprove").innerText = approveCount;
            document.getElementById("countDisapprove").innerText = disapproveCount;
            document.getElementById("countAbstain").innerText = abstainCount;

            if (totalVotesCastDisplay) {
                totalVotesCastDisplay.innerText = approveCount + disapproveCount + abstainCount;
            }

            // Update Chart
            updateChart([approveCount, disapproveCount, abstainCount]);
        });

        // Listen to settings for eligible voters
        const settingsDocRef = doc(db, "settings", "eligible_voters");
        unsubscribeSettings = onSnapshot(settingsDocRef, (docSnap) => {
            if (docSnap.exists() && totalEligibleDisplay) {
                totalEligibleDisplay.innerText = docSnap.data().count || 0;
            } else if (totalEligibleDisplay) {
                totalEligibleDisplay.innerText = 0;
            }
        });
    }

    function updateChart(dataValues) {
        const ctx = document.getElementById('voteChart');
        if (!ctx) return;

        if (voteChartInstance) {
            voteChartInstance.data.datasets[0].data = dataValues;
            voteChartInstance.update();
        } else {
            voteChartInstance = new Chart(ctx.getContext('2d'), {
                type: 'pie', // Changed to Pie as per prompt
                data: {
                    labels: ['เห็นชอบ', 'ไม่เห็นชอบ', 'งดออกเสียง'],
                    datasets: [{
                        data: dataValues,
                        backgroundColor: [
                            'rgba(25, 135, 84, 0.95)', // success
                            'rgba(220, 53, 69, 0.95)', // danger
                            'rgba(108, 117, 125, 0.95)' // secondary
                        ],
                        borderColor: '#ffffff',
                        borderWidth: 2,
                        hoverOffset: 10
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: {
                                font: {
                                    family: "'Sarabun', sans-serif",
                                    size: 14
                                },
                                padding: 20
                            }
                        },
                        tooltip: {
                            callbacks: {
                                label: function (context) {
                                    let label = context.label || '';
                                    if (label) {
                                        label += ': ';
                                    }
                                    if (context.parsed !== null) {
                                        label += context.parsed + ' เสียง';
                                    }
                                    return label;
                                }
                            }
                        }
                    }
                }
            });
        }
    }
});
