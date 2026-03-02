import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-firestore.js";

// TODO: Replace with your app's Firebase project configuration
// --------------------------------------------------------------------------------------------------
const firebaseConfig = {
    apiKey: "AIzaSyA3p6gzKGztYVcKUKZELWqBvLyIbtfTwhQ",
    authDomain: "referendum-45873.firebaseapp.com",
    projectId: "referendum-45873",
    storageBucket: "referendum-45873.firebasestorage.app",
    messagingSenderId: "1056026819137",
    appId: "1:1056026819137:web:adc7256954fc43618aa4c0",
    measurementId: "G-CYEEXZP0XK"
};
// --------------------------------------------------------------------------------------------------

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

document.addEventListener("DOMContentLoaded", () => {
    const votingButtons = document.querySelectorAll(".btn-vote");
    const cooldownMessage = document.getElementById("cooldownMessage");
    const cooldownSecondsSpan = document.getElementById("cooldownSeconds");

    const cooldownProgressBar = document.getElementById("cooldownProgressBar");

    if (!votingButtons.length) return; // Prevent errors on admin.html

    // Check cooldown
    const lastVoteTime = localStorage.getItem("lastVoteTime");
    const currentTime = new Date().getTime();
    const cooldownDuration = 5000; // 5 seconds

    if (lastVoteTime && (currentTime - lastVoteTime < cooldownDuration)) {
        // Cooldown active
        disableButtons();
        let actualRemainingMs = cooldownDuration - (currentTime - lastVoteTime);
        let remainingTime = Math.ceil(actualRemainingMs / 1000);
        showCooldown(remainingTime);

        if (cooldownProgressBar) {
            let elapsedPercent = ((currentTime - lastVoteTime) / cooldownDuration) * 100;
            cooldownProgressBar.style.transition = 'none';
            cooldownProgressBar.style.width = elapsedPercent + '%';

            // Force reflow
            void cooldownProgressBar.offsetWidth;

            cooldownProgressBar.style.transition = `width ${actualRemainingMs}ms linear`;
            cooldownProgressBar.style.width = '100%';
        }

        const interval = setInterval(() => {
            remainingTime--;
            if (remainingTime <= 0) {
                clearInterval(interval);
                enableButtons();
                hideCooldown();
                localStorage.removeItem("lastVoteTime");
                if (cooldownProgressBar) {
                    cooldownProgressBar.style.transition = 'none';
                    cooldownProgressBar.style.width = '100%';
                }
            } else {
                cooldownSecondsSpan.textContent = remainingTime;
            }
        }, 1000);
    } else {
        if (cooldownProgressBar) {
            cooldownProgressBar.style.width = '100%';
        }
    }

    votingButtons.forEach(btn => {
        btn.addEventListener("click", async () => {
            if (btn.disabled) return;

            const voteStatus = btn.getAttribute("data-vote");
            let voteLabelStr = "";
            let btnColor = "";

            if (voteStatus === "Approve") { voteLabelStr = "เห็นชอบ"; btnColor = "#198754"; }
            else if (voteStatus === "Disapprove") { voteLabelStr = "ไม่เห็นชอบ"; btnColor = "#dc3545"; }
            else if (voteStatus === "Abstain") { voteLabelStr = "งดออกเสียง"; btnColor = "#6c757d"; }

            // SweetAlert Confirm (One click then confirm to prevent misclicks)
            const result = await Swal.fire({
                title: 'ยืนยันลงมติลับ?',
                html: `คุณกำลังลงคะแนนเสียง: <b style="color: ${btnColor}" class="fs-5">${voteLabelStr}</b><br><br><span class="text-danger fs-6"><i class="bi bi-shield-lock-fill"></i> ระบบจะไม่บันทึกตัวตนของคุณ</span>`,
                icon: 'question',
                showCancelButton: true,
                confirmButtonColor: btnColor,
                cancelButtonColor: '#adb5bd',
                confirmButtonText: 'ยืนยันลงคะแนน',
                cancelButtonText: 'ยกเลิก',
                reverseButtons: true
            });

            if (result.isConfirmed) {
                try {
                    // Show loading
                    Swal.fire({
                        title: 'กำลังส่งคะแนนเสียง...',
                        allowOutsideClick: false,
                        didOpen: () => {
                            Swal.showLoading();
                        }
                    });

                    // Save to Firestore (Anonymous)
                    await addDoc(collection(db, "votes"), {
                        vote_status: voteStatus,
                        timestamp: serverTimestamp(),
                        is_anonymous: true
                    });

                    // Set cooldown
                    localStorage.setItem("lastVoteTime", new Date().getTime());

                    // Success message
                    await Swal.fire({
                        icon: 'success',
                        title: 'ลงคะแนนสำเร็จ!',
                        text: 'ระบบกำลังเริ่มใหม่...',
                        timer: 1500,
                        showConfirmButton: false
                    });

                    // Reload page
                    window.location.reload();

                } catch (error) {
                    console.error("Error adding document: ", error);

                    if (error.code === 'permission-denied') {
                        Swal.fire({
                            icon: 'error',
                            title: 'เกิดข้อผิดพลาดด้านสิทธิ์',
                            text: 'ไม่สามารถบันทึกข้อมูลได้ เนื่องจากติดสิทธิ์ใช้งาน (Permission Denied)',
                            confirmButtonColor: '#0A3273'
                        });
                    } else if (error.message.includes("YOUR_API_KEY")) {
                        Swal.fire({
                            icon: 'warning',
                            title: 'ยังไม่ได้เชื่อมต่อ Firebase',
                            text: 'กรุณานำ Firebase Config ของคุณมาใส่ในไฟล์ app.js',
                            confirmButtonColor: '#0A3273'
                        });
                    } else {
                        Swal.fire({
                            icon: 'error',
                            title: 'บันทึกล้มเหลว',
                            text: 'ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้ ลองใหม่อีกครั้ง',
                            confirmButtonColor: '#0A3273'
                        });
                    }
                }
            }
        });
    });

    function disableButtons() {
        votingButtons.forEach(btn => btn.disabled = true);
    }

    function enableButtons() {
        votingButtons.forEach(btn => btn.disabled = false);
    }

    function showCooldown(seconds) {
        cooldownSecondsSpan.textContent = seconds;
        cooldownMessage.classList.remove("d-none");
    }

    function hideCooldown() {
        cooldownMessage.classList.add("d-none");
    }
});
