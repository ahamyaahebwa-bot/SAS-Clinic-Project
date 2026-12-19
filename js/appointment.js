// Appointment request page: saves the request to Supabase (table "appointments").
// Visitors can only ADD a request. They cannot read or change anything, so we only use insert() and never ask for the row back.

const form = document.getElementById("appointmentForm");
const errorBox = document.getElementById("appointmentError");
const doneBox = document.getElementById("appointmentDone");
const dateInput = document.getElementById("apptDate");

// ---------- Preferred date: from today up to 90 days ahead (local time) ----------
function setDateLimits() {
  if (!dateInput) return;
  const today = new Date();
  const last = new Date();
  last.setDate(today.getDate() + 90);
  dateInput.min = today.toLocaleDateString("en-CA");   // "en-CA" prints YYYY-MM-DD
  dateInput.max = last.toLocaleDateString("en-CA");
}
setDateLimits();

// ---------- Pre-fill from the link the visitor came from ----------
//   appointment.html?department=Cardiology   (Departments page)
//   appointment.html?service=Pediatrics      (Services pop-up)
const params = new URLSearchParams(window.location.search);

// Services that are not a department of their own go to the department that handles them
const serviceToDepartment = {
  "Hi-tech lab diagnostics": "Laboratory & Imaging",
  "2D/3D hi-tech ultrasound": "Laboratory & Imaging",
  "Premarital lab tests": "Laboratory & Imaging",
  "Family Physician": "General Medicine",
  "Pediatrics": "Maternity & Pediatrics",
  "Inpatient/Outpatient services": "Outpatient Clinic"
};

const wanted = params.get("department") || params.get("dept") || params.get("service");
if (wanted) {
  const name = serviceToDepartment[wanted] || wanted;
  const option = Array.from(document.getElementById("apptDept").options).find((o) => o.value === name);
  if (option) document.getElementById("apptDept").value = name;
}
const branchParam = params.get("branch");
if (branchParam) {
  const radio = Array.from(document.querySelectorAll('input[name="branch"]')).find((r) => r.value === branchParam);
  if (radio) radio.checked = true;
}

// ---------- Messages ----------
function showError(err) {
  errorBox.hidden = false;
  errorBox.innerHTML = "";
  const main = document.createElement("strong");
  main.textContent = "We could not send your request.";
  const help = document.createElement("span");
  help.textContent = " Please check your internet connection and try again, or call us.";
  errorBox.append(main, help);

  if (err && err.message) {                       // technical detail, helpful while testing (you can remove these lines before launch)
    const detail = document.createElement("small");
    detail.textContent = "Details: " + err.message;
    errorBox.append(document.createElement("br"), detail);
  }
}

function showDone(booking) {
  form.hidden = true;
  doneBox.hidden = false;

  document.getElementById("doneText").textContent =
    `Thank you, ${booking.patient_name}. We have recorded your request. Our team will call you on ${booking.patient_phone} to confirm your appointment.`;

  const chips = document.getElementById("doneChips");
  chips.innerHTML = "";
  [booking.branch, booking.department, booking.preferred_date, booking.visit_type].forEach((text) => {
    const chip = document.createElement("span");
    chip.textContent = text;
    chips.append(chip);
  });
  doneBox.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- Send the request ----------
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorBox.hidden = true;

  const btn = form.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = "Sending...";

  try {
    if (!window.sasSupabase) {
      throw new Error("The connection to the database is missing. Please refresh the page.");
    }

    const booking = {
      patient_name: document.getElementById("apptName").value.trim(),
      patient_email: document.getElementById("apptEmail").value.trim(),
      patient_phone: document.getElementById("apptPhone").value.trim(),
      branch: form.querySelector('input[name="branch"]:checked').value,
      department: document.getElementById("apptDept").value,
      visit_type: document.getElementById("apptType").value,
      reason: document.getElementById("apptReason").value,
      preferred_date: dateInput.value,
      status: "pending"
    };

    const { error } = await window.sasSupabase.from("appointments").insert(booking);
    if (error) throw error;

    showDone(booking);
  } catch (err) {
    console.error("Appointment request failed:", err);   // also visible in the browser console (F12)
    showError(err);
  } finally {
    btn.disabled = false;
    btn.textContent = "Send appointment request";
  }
});

// ---------- "Make another request" ----------
document.getElementById("bookAnother").addEventListener("click", () => {
  form.reset();
  setDateLimits();
  doneBox.hidden = true;
  form.hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "start" });
});