import React, { useState, useEffect } from "react";
import "./styles/ApplicationSummary.css";
import apiInstance from "../../utils/axios";
import { useAuthStore } from "../../store/auth";
import Swal from "sweetalert2";

const Toast = Swal.mixin({
  toast: true,
  position: "top",
  showConfirmButton: false,
  timer: 1500,
  timerProgressBar: true,
});

// Flip to false if AgentEmail should be optional
const AGENT_EMAIL_REQUIRED = true;
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// ── Normalize backend's string-enum status ("Pending") to numeric codes ──
const normalizeStatus = (status) => {
  if (status === null || status === undefined || status === "") return null;
  if (typeof status === "number") return status;
  const map = {
    "1": 1,
    submitted: 1,
    "2": 2,
    pending: 2,
    "3": 3,
    underreview: 3,
    "under review": 3,
    "4": 4,
    rejected: 4,
    "5": 5,
    approved: 5,
  };
  return map[String(status).toLowerCase()] ?? null;
};

// Treat a brand-new applicant (status still null) the same as
// Pending — both should be editable/submittable, along with Rejected.
const isEditableStatus = (status) =>
  status === null || status === 2 || status === 4;

function ApplicationSummary({ setCurrentStep }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [personalInfoId, setPersonalInfoId] = useState("");
  const [userName, setUserName] = useState("");
  const authData = useAuthStore((state) => state.allUserData);
  const [applicationStatus, setApplicationStatus] = useState(null); // normalized numeric
  const [submissionDate, setSubmissionDate] = useState("");
  const [isResubmitting, setIsResubmitting] = useState(false);

  // ── Agent Email ──
  const [agentEmail, setAgentEmail] = useState("");
  const [agentEmailError, setAgentEmailError] = useState("");
  const [agentEmailTouched, setAgentEmailTouched] = useState(false);

  const [showInstructionsMobile, setShowInstructionsMobile] = useState(false);
  const [showNextStepsMobile, setShowNextStepsMobile] = useState(false);

  useEffect(() => {
    const fetchPersonalInfo = async () => {
      if (!authData) return;
      const userId = authData["uid"];
      try {
        const response = await apiInstance.get(
          `StudentPersonalInfo/user/${userId}`
        );
        if (response?.data?.result) {
          const savedData = response.data.result;
          const studentId = savedData.id || "";
          setPersonalInfoId(studentId);

          const fullName = [
            savedData.firstName || "",
            savedData.middleName ? savedData.middleName + " " : "",
            savedData.lastName || "",
          ]
            .join(" ")
            .trim();
          setUserName(fullName || "");

          if (studentId) {
            try {
              const appResponse = await apiInstance.get(
                `StudentApplication/application?StudentPersonalInformationId=${studentId}`
              );
              if (appResponse?.data?.result) {
                const result = appResponse.data.result;
                const status = normalizeStatus(result.applicationStatus);
                setApplicationStatus(status);

                if (result.createdAt) {
                  setSubmissionDate(result.createdAt);
                } else {
                  setSubmissionDate("");
                }

                // Prefill AgentEmail if the backend returns it on the application
                if (result.agentEmail) {
                  setAgentEmail(result.agentEmail);
                }

                if (status >= 1 && status !== 4 && status !== 2) {
                  setIsSubmitted(true);
                } else {
                  setIsSubmitted(false);
                }
              }
            } catch (err) {
              console.log(`No application found or error: ${err.message}`);
              setApplicationStatus(2);
            }
          }
        }
      } catch (error) {
        console.error(`Error fetching personal info: ${error.message}`);
        setUserName("");
      }
    };
    fetchPersonalInfo();
  }, [authData]);

  const getStatusText = (status) => {
    const statusMap = {
      1: "Submitted",
      2: "Pending",
      3: "Under Review",
      4: "Rejected",
      5: "Approved",
    };
    return statusMap[status] || "Unknown";
  };

  const getStatusContent = (status) => {
    switch (status) {
      case 1:
        return {
          message:
            "Your application has been successfully submitted and is awaiting initial review.",
          instructions: [
            "Application queued",
            "Processing will begin shortly",
            "No further action required",
          ],
        };
      case 2:
        return {
          message:
            "Review all sections of your application before final submission.",
          instructions: [
            "Changes locked after submission",
            "Review starts immediately",
            "Email updates will be sent",
          ],
          note: "Ensure accuracy—changes are not possible after submission.",
        };
      case 3:
        return {
          message: "Your application is currently under review.",
          instructions: [
            "Team evaluating details",
            "We may request more info",
            "Monitor your email",
          ],
          note: "Thorough review may take time. Thank you for your patience.",
        };
      case 4:
        return {
          message:
            "Your application was not successful. You may edit and resubmit.",
          instructions: [
            "Read rejection feedback",
            "Improve weak areas",
            "Update documents/details",
            "Resubmit when ready",
          ],
          note: "Use the feedback to strengthen your resubmission.",
        };
      case 5:
        return {
          message: "Congratulations! Your application has been approved.",
          instructions: [
            "Check email for next steps",
            "Complete enrollment tasks",
          ],
          note: "",
        };
      default:
        return {
          message:
            "Complete all required sections before submitting your application.",
          instructions: [
            "Fill required forms",
            "Upload documents",
            "Review details",
            "Submit when ready",
          ],
          note: "Provide accurate information to avoid delays.",
        };
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return null;
    try {
      if (dateString.includes(" ")) return dateString;
      const date = new Date(dateString);
      return date.toISOString().replace("T", " ").slice(0, 19);
    } catch {
      return dateString;
    }
  };

  // ── Shared validation ──
  const validateAgentEmail = () => {
    setAgentEmailTouched(true);
    if (!agentEmail) {
      if (AGENT_EMAIL_REQUIRED) {
        setAgentEmailError("Agent email is required");
        return false;
      }
      setAgentEmailError("");
      return true;
    }
    if (!isValidEmail(agentEmail)) {
      setAgentEmailError("Enter a valid email address");
      return false;
    }
    setAgentEmailError("");
    return true;
  };

  const handleAgentEmailChange = (value) => {
    setAgentEmail(value);
    if (agentEmailTouched) {
      if (!value && AGENT_EMAIL_REQUIRED) {
        setAgentEmailError("Agent email is required");
      } else if (value && !isValidEmail(value)) {
        setAgentEmailError("Enter a valid email address");
      } else {
        setAgentEmailError("");
      }
    }
  };

  // ── Builds the query string with AgentEmail included ──
  const buildSubmitUrl = () => {
    const params = new URLSearchParams({
      StudentPersonalInformationId: personalInfoId,
    });
    if (agentEmail) params.append("AgentEmail", agentEmail);
    return `StudentApplication/application?${params.toString()}`;
  };

  const handleResubmitRejected = async () => {
    if (!personalInfoId) {
      Swal.fire({
        title: "Error",
        text: "Missing personal information.",
        icon: "error",
      });
      return;
    }
    if (!validateAgentEmail()) {
      Toast.fire({ icon: "warning", title: "Enter a valid agent email" });
      return;
    }
    Swal.fire({
      title: "Resubmit Application",
      text: "Confirm you have addressed feedback before resubmitting.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Yes, Resubmit",
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      setIsResubmitting(true);
      try {
        Swal.fire({
          title: "Resubmitting...",
          allowOutsideClick: false,
          didOpen: () => Swal.showLoading(),
        });
        await apiInstance.post(buildSubmitUrl());
        Swal.close();
        setApplicationStatus(1);
        setIsSubmitted(true);
        Toast.fire({ icon: "success", title: "Application resubmitted" });
      } catch (error) {
        Swal.close();
        Swal.fire({
          title: "Resubmission Failed",
          text:
            error.response?.data?.message ||
            "An error occurred. Please try again.",
          icon: "error",
        });
      } finally {
        setIsResubmitting(false);
      }
    });
  };

  const handleFinalSubmit = async () => {
    if (!personalInfoId) {
      Swal.fire({
        title: "Error",
        text: "Missing personal information.",
        icon: "error",
      });
      return;
    }
    if (!isEditableStatus(applicationStatus)) {
      Swal.fire({
        title: "Cannot Submit",
        text: `Current status: ${getStatusText(
          applicationStatus
        )}. Only Pending or Rejected can submit.`,
        icon: "warning",
      });
      return;
    }
    if (!validateAgentEmail()) {
      Toast.fire({ icon: "warning", title: "Enter a valid agent email" });
      return;
    }

    const isResubmission = applicationStatus === 4;
    Swal.fire({
      title: isResubmission ? "Resubmit Application" : "Submit Application",
      text: isResubmission
        ? "Confirm your corrections before resubmitting."
        : "You cannot edit after final submission. Proceed?",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: isResubmission ? "Resubmit" : "Submit",
    }).then(async (result) => {
      if (!result.isConfirmed) return;
      setIsSubmitting(true);
      try {
        Swal.fire({
          title: isResubmission ? "Resubmitting..." : "Submitting...",
          allowOutsideClick: false,
          didOpen: () => Swal.showLoading(),
        });
        await apiInstance.post(buildSubmitUrl());
        Swal.close();
        setIsSubmitted(true);
        setApplicationStatus(1);
        Toast.fire({
          icon: "success",
          title: isResubmission ? "Resubmitted" : "Submitted",
        });
      } catch (error) {
        Swal.close();
        Toast.fire({
          icon: "error",
          title: isResubmission ? "Resubmission failed" : "Submission failed",
        });
      } finally {
        setIsSubmitting(false);
      }
    });
  };

  const handleEditApplication = () => {
    Swal.fire({
      title: "Edit Application",
      text: "You will return to the form to make corrections.",
      icon: "info",
      showCancelButton: true,
      confirmButtonText: "Proceed",
    }).then((r) => {
      if (r.isConfirmed) setCurrentStep("personal-info");
    });
  };

  const statusContent = getStatusContent(applicationStatus);
  const shouldShowSubmissionForm =
    !isSubmitted || applicationStatus === 2 || applicationStatus === 4;

  const isSubmitDisabled =
    isSubmitting ||
    (AGENT_EMAIL_REQUIRED && !agentEmail) ||
    (agentEmail && !isValidEmail(agentEmail));

  const resubmissionMetaBlock =
    applicationStatus === 4 &&
      shouldShowSubmissionForm &&
      (userName || submissionDate) ? (
      <div className="resubmission-meta-block">
        <div className="meta-row">
          <span className="meta-label">Status:</span>
          <span className="meta-value">{getStatusText(applicationStatus)}</span>
        </div>
        {submissionDate && (
          <div className="meta-row">
            <span className="meta-label">Rejection Date:</span>
            <span className="meta-value">{formatDate(submissionDate)}</span>
          </div>
        )}
        {userName && (
          <div className="meta-row">
            <span className="meta-label">Applicant:</span>
            <span className="meta-value">{userName}</span>
          </div>
        )}
      </div>
    ) : null;

  const agentEmailField = (
    <div className="agent-email-block mb-3">
      <label
        htmlFor="agentEmail"
        style={{ fontWeight: 600, display: "block", marginBottom: 4 }}
      >
        Agent Email {AGENT_EMAIL_REQUIRED ? "*" : "(optional)"}
      </label>
      <input
        id="agentEmail"
        type="email"
        className="form-control"
        placeholder="agent@example.com"
        value={agentEmail}
        onChange={(e) => handleAgentEmailChange(e.target.value)}
        onBlur={validateAgentEmail}
        disabled={isSubmitting || isResubmitting}
        style={{
          width: "100%",
          padding: 8,
          border: `2px solid ${agentEmailError ? "#dc3545" : "#e5e7eb"}`,
          borderRadius: 6,
        }}
      />
      {agentEmailError && (
        <small style={{ color: "#dc3545" }}>{agentEmailError}</small>
      )}
    </div>
  );

  return (
    <div className="application-summary-container">
      {shouldShowSubmissionForm ? (
        <>
          <h2 className="application-summary-title">Review &amp; Submit</h2>

          {applicationStatus && (
            <div
              className={`application-status ${getStatusText(applicationStatus)
                .toLowerCase()
                .replace(" ", "-")}`}
            >
              <p>
                Current Application Status:{" "}
                <strong>{getStatusText(applicationStatus)}</strong>
              </p>
            </div>
          )}

          <div className="summary-message">
            <p className="compact-text">{statusContent.message}</p>
          </div>

          {resubmissionMetaBlock}

          {agentEmailField}

          <div className="mobile-collapse-wrapper">
            <button
              type="button"
              className="collapse-toggle"
              onClick={() => setShowInstructionsMobile((prev) => !prev)}
              aria-expanded={showInstructionsMobile}
            >
              {showInstructionsMobile ? "−" : "+"}{" "}
              {applicationStatus === 4
                ? "Resubmission Instructions"
                : applicationStatus === 2
                  ? "Submission Instructions"
                  : "Status Notes"}
            </button>
            <div
              className={`collapse-content ${showInstructionsMobile ? "open" : ""
                }`}
            >
              <div className="summary-instructions">
                <p className="mobile-heading">
                  {applicationStatus === 2
                    ? "Once you submit:"
                    : applicationStatus === 4
                      ? "To resubmit:"
                      : "Information:"}
                </p>
                <ul>
                  {statusContent.instructions.map((instruction, index) => (
                    <li key={index}>{instruction}</li>
                  ))}
                </ul>
              </div>
              {statusContent.note && (
                <div
                  className={`status-specific-note mobile-note ${getStatusText(
                    applicationStatus
                  )
                    .toLowerCase()
                    .replace(" ", "-")}`}
                >
                  <strong>Important:</strong> {statusContent.note}
                </div>
              )}
            </div>
          </div>

          <div className="desktop-only">
            <div className="summary-instructions">
              <p>
                {applicationStatus === 2
                  ? "Once you submit your application:"
                  : applicationStatus === 4
                    ? "To resubmit your application:"
                    : "Current status information:"}
              </p>
              <ul>
                {statusContent.instructions.map((instruction, index) => (
                  <li key={index}>{instruction}</li>
                ))}
              </ul>
            </div>
            {statusContent.note && (
              <div
                className={`status-specific-note ${getStatusText(
                  applicationStatus
                )
                  .toLowerCase()
                  .replace(" ", "-")}`}
              >
                <strong>Important:</strong> {statusContent.note}
              </div>
            )}
          </div>

          <div className="button-group non-mobile">
            <button
              onClick={() => setCurrentStep("supporting-documents")}
              className="btn btn-outline-primary application-summary-button"
              disabled={isSubmitting}
            >
              ⬅ Back to Documents
            </button>

            <div className="action-buttons">
              {applicationStatus === 4 && (
                <button
                  onClick={handleEditApplication}
                  className="btn btn-outline-secondary application-summary-button edit-button"
                  disabled={isSubmitting}
                >
                  ✏️ Edit Application
                </button>
              )}
              {isEditableStatus(applicationStatus) && (
                <button
                  onClick={handleFinalSubmit}
                  className="btn btn-primary application-summary-button submit-button"
                  disabled={isSubmitDisabled}
                  title={
                    isSubmitDisabled && AGENT_EMAIL_REQUIRED && !agentEmail
                      ? "Enter an agent email to continue"
                      : undefined
                  }
                >
                  {isSubmitting ? (
                    <>
                      <span
                        className="spinner-border spinner-border-sm me-2"
                        role="status"
                        aria-hidden="true"
                      ></span>
                      {applicationStatus === 4
                        ? "Resubmitting..."
                        : "Submitting..."}
                    </>
                  ) : applicationStatus === 4 ? (
                    "Resubmit Application 🔄"
                  ) : (
                    "Submit Application 🚀"
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="mobile-button-stack">
            <button
              onClick={() => setCurrentStep("supporting-documents")}
              className="btn btn-outline-primary"
              disabled={isSubmitting}
            >
              ⬅ Documents
            </button>
            {applicationStatus === 4 && (
              <button
                onClick={handleEditApplication}
                className="btn btn-outline-secondary"
                disabled={isSubmitting}
              >
                ✏️ Edit
              </button>
            )}
            {isEditableStatus(applicationStatus) && (
              <button
                onClick={handleFinalSubmit}
                className="btn btn-primary"
                disabled={isSubmitDisabled}
              >
                {isSubmitting
                  ? applicationStatus === 4
                    ? "Resubmitting..."
                    : "Submitting..."
                  : applicationStatus === 4
                    ? "Resubmit 🔄"
                    : "Submit 🚀"}
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <h2 className="application-summary-title">
            {applicationStatus === 5
              ? "Application Approved! 🎉"
              : applicationStatus === 4
                ? "Application Rejected"
                : applicationStatus === 3
                  ? "Application Under Review 🔍"
                  : "Application Submitted ✅"}
          </h2>

          <div
            className={`application-status ${getStatusText(
              applicationStatus || 1
            )
              .toLowerCase()
              .replace(" ", "-")}`}
          >
            <p>
              Current Status:{" "}
              <strong>{getStatusText(applicationStatus || 1)}</strong>
            </p>
          </div>

          <p className="application-summary-text compact-text">
            {getStatusContent(applicationStatus || 1).message}
          </p>

          <div className="mobile-collapse-wrapper">
            <button
              type="button"
              className="collapse-toggle"
              onClick={() => setShowNextStepsMobile((prev) => !prev)}
              aria-expanded={showNextStepsMobile}
            >
              {showNextStepsMobile ? "−" : "+"} Next Steps
            </button>
            <div
              className={`collapse-content ${showNextStepsMobile ? "open" : ""
                }`}
            >
              <ul className="compact-ul">
                {getStatusContent(applicationStatus || 1).instructions.map(
                  (instruction, index) => (
                    <li key={index}>{instruction}</li>
                  )
                )}
              </ul>
            </div>
          </div>

          <div className="desktop-only">
            <div className="next-steps-section">
              <h3>
                {applicationStatus === 5
                  ? "Enrollment Steps"
                  : applicationStatus === 4
                    ? "Resubmission Options"
                    : applicationStatus === 3
                      ? "What Happens Next"
                      : "Next Steps"}
              </h3>
              <ul>
                {getStatusContent(applicationStatus || 1).instructions.map(
                  (instruction, index) => (
                    <li key={index}>{instruction}</li>
                  )
                )}
              </ul>
            </div>
          </div>

          {(userName || submissionDate) && (
            <div className="submission-details compact-details">
              {userName && (
                <p>
                  <strong>Applicant:</strong> {userName}
                </p>
              )}
              {submissionDate && (
                <p>
                  <strong>
                    {applicationStatus === 4 ? "Rejection" : "Submission"} Date:
                  </strong>{" "}
                  {formatDate(submissionDate)}
                </p>
              )}
              {agentEmail && (
                <p>
                  <strong>Agent Email:</strong> {agentEmail}
                </p>
              )}
            </div>
          )}

          {getStatusContent(applicationStatus || 1).note && (
            <div
              className={`status-specific-note submitted ${getStatusText(
                applicationStatus || 1
              )
                .toLowerCase()
                .replace(" ", "-")}`}
            >
              <strong>Note:</strong>{" "}
              {getStatusContent(applicationStatus || 1).note}
            </div>
          )}

          <div className="submitted-action-buttons non-mobile">
            <button
              onClick={() => setCurrentStep("dashboard-home")}
              className="btn btn-primary application-summary-button"
            >
              ⬅ Back to Dashboard
            </button>
            {applicationStatus === 4 && (
              <button
                onClick={handleResubmitRejected}
                className="btn resubmit-button application-summary-button submit-button"
                disabled={isResubmitting}
              >
                {isResubmitting ? "Resubmitting..." : "🔄 Resubmit Application"}
              </button>
            )}
          </div>

          <div className="mobile-button-stack">
            <button
              onClick={() => setCurrentStep("dashboard-home")}
              className="btn btn-primary"
            >
              Dashboard
            </button>
            {applicationStatus === 4 && (
              <button
                onClick={handleResubmitRejected}
                className="btn resubmit-button"
                disabled={isResubmitting}
              >
                {isResubmitting ? "Resubmitting..." : "Resubmit 🔄"}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default ApplicationSummary;