import React, { useState, useEffect } from "react";
import apiInstance from "../../utils/axios";
import { useAuthStore } from "../../store/auth";
import VigicaLoader from "../shared/VigicaLoader";
import "./styles/AcademicDocuments.css";
import Swal from "sweetalert2";

// Toast
const Toast = Swal.mixin({
  toast: true,
  position: "top",
  showConfirmButton: false,
  timer: 1500,
  timerProgressBar: true,
});

// Normalize backend's string-enum status to numeric codes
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

// Normalize backend's ProgramLevel enum (BSC=0, MSC=1, PHD=2 by default
// C# numbering, but may serialize as the string name instead).
const normalizeProgramLevel = (level) => {
  if (level === null || level === undefined || level === "") return null;
  if (typeof level === "number") return level;

  const map = {
    "0": 0,
    bsc: 0,
    "1": 1,
    msc: 1,
    "2": 2,
    phd: 2,
  };

  return map[String(level).toLowerCase()] ?? null;
};

// Base document types
const baseDocumentTypes = [
  "Degree Certificate",
  "WAEC Certificate",
  "Official Transcript",
  "Proof of English Proficiency",
];

const documentAPIMap = {
  "Degree Certificate": {
    uploadUrl: "DegreeCert",
    statusUrl: "DegreeCert/document",
    deleteUrl: "DegreeCert",
    viewKey: "degreeCertificategoogledocviewurl",
    downloadKey: "degreeCertificatedownloadurl",
  },
  "WAEC Certificate": {
    uploadUrl: "WaecOrNeco",
    statusUrl: "WaecOrNeco/document",
    deleteUrl: "WaecOrNeco",
    viewKey: "waecOrNecoCertificateDucumentgoogledocviewurl",
    downloadKey: "waecOrNecoCertificateDucumentdownloadurl",
  },
  "Official Transcript": {
    uploadUrl: "OfficialTranscript",
    statusUrl: "OfficialTranscript/document",
    deleteUrl: "OfficialTranscript",
    viewKey: "officialTranscriptDocumentgoogledocviewurl",
    downloadKey: "officialTranscriptDocumentdownloadurl",
  },
  "Proof of English Proficiency": {
    uploadUrl: "EnglishProof",
    statusUrl: "EnglishProof/document",
    deleteUrl: "EnglishProof",
    viewKey: "englishProficiencyProofDocumentgoogledocviewurl",
    downloadKey: "englishProficiencyProofDocumentdownloadurl",
  },
  "Research Proposal": {
    uploadUrl: "ResearchProposal",
    statusUrl: "ResearchProposal/document",
    deleteUrl: "ResearchProposal",
    viewKey: "researchProposalgoogledocviewurl",
    downloadKey: "researchProposaldownloadurl",
  },
};

export default function AcademicDocuments({ onContinue, onBack }) {
  const authData = useAuthStore((s) => s.allUserData);

  const [studentPersonalInfoId, setStudentPersonalInfoId] = useState("");
  const [applicationStatus, setApplicationStatus] = useState(null);
  const [isPhDProgram, setIsPhDProgram] = useState(false);

  const phdRequiredTypes = ["Research Proposal", "Official Transcript"];

  const [documentTypes, setDocumentTypes] = useState([...baseDocumentTypes]);
  const [expanded, setExpanded] = useState("Degree Certificate");
  const [uploadedFiles, setUploadedFiles] = useState({});
  const [uploadProgress, setUploadProgress] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);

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

  const canEdit =
    applicationStatus === null ||
    applicationStatus === 2 ||
    applicationStatus === 4;

  const getViewLabel = (type) => {
    if (type === "Proof of English Proficiency") {
      return "View English Proof";
    }
    return `View ${type}`;
  };

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      if (!authData) {
        if (isMounted) setLoading(false);
        return;
      }

      try {
        const userId = authData.uid;

        if (!userId) {
          setLoading(false);
          return;
        }

        const personalRes = await apiInstance.get(
          `StudentPersonalInfo/user/${userId}`
        );
        const personalInfo = personalRes?.data?.result;
        const personalId = personalInfo?.id;

        if (!personalId) {
          setLoading(false);
          return;
        }

        if (!isMounted) return;
        setStudentPersonalInfoId(personalId);

        let currentApplicationStatus = 2;

        try {
          const appRes = await apiInstance.get(
            `StudentApplication/application?StudentPersonalInformationId=${personalId}`
          );

          if (appRes?.data?.result) {
            const normalized = normalizeStatus(
              appRes.data.result.applicationStatus
            );
            currentApplicationStatus = normalized === null ? 2 : normalized;
          }
        } catch (error) {
          console.warn("Unable to load application status:", error);
          currentApplicationStatus = 2;
        }

        if (!isMounted) return;
        setApplicationStatus(currentApplicationStatus);

        const currentCanEdit =
          currentApplicationStatus === null ||
          currentApplicationStatus === 2 ||
          currentApplicationStatus === 4;

        let phdProgram = false;

        try {
          const acadRes = await apiInstance.get(
            `Academic/StudentInformationId?PersonalInformationId=${personalId}`
          );
          const academicResult = acadRes?.data?.result;
          const level = normalizeProgramLevel(
            academicResult?.program?.programLevel
          );

          if (level === 2) {
            phdProgram = true;
          }
        } catch (error) {
          console.warn("Unable to determine program level:", error);
        }

        if (!phdProgram) {
          const lsFlag = localStorage.getItem("isPhDProgram");
          if (lsFlag === "true") {
            phdProgram = true;
          }
        }

        if (!isMounted) return;
        setIsPhDProgram(phdProgram);

        if (phdProgram) {
          setDocumentTypes((prev) =>
            prev.includes("Research Proposal")
              ? prev
              : [...prev, "Research Proposal"]
          );
        } else {
          setDocumentTypes([...baseDocumentTypes]);
        }

        const allPotentialTypes = [...baseDocumentTypes, "Research Proposal"];

        const fetches = allPotentialTypes.map(async (type) => {
          const meta = documentAPIMap[type];
          if (!meta) return null;

          try {
            const fileRes = await apiInstance.get(
              `${meta.uploadUrl}/${personalId}`
            );
            const docId = fileRes?.data?.result?.id;
            if (!docId) return null;

            const docDetailsRes = await apiInstance.get(
              `${meta.statusUrl}?DocId=${docId}`
            );
            const data = docDetailsRes?.data?.result;
            if (!data) return null;

            const downloadUrl = data[meta.downloadKey];
            const viewUrl = data[meta.viewKey];

            return {
              type,
              file: {
                name: downloadUrl?.split("/").pop() || `${type}.pdf`,
                url: downloadUrl,
                viewUrl,
                docId: data.id,
                locked: !currentCanEdit,
              },
            };
          } catch (error) {
            return null;
          }
        });

        const results = await Promise.all(fetches);
        if (!isMounted) return;

        const existing = {};
        results.forEach((result) => {
          if (result) existing[result.type] = result.file;
        });

        setUploadedFiles(existing);
      } catch (err) {
        console.warn("Error initializing docs module:", err?.message || err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    load();

    return () => {
      isMounted = false;
    };
  }, [authData]);

  const handleToggle = (type) => {
    setExpanded((prev) => (prev === type ? null : type));
  };

  const showBlockingLoader = (title) =>
    Swal.fire({
      title,
      html: "Please wait",
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => {
        Swal.showLoading();
      },
    });

  const uploadFile = async (type, file) => {
    if (!file) return;

    if (!canEdit) {
      Toast.fire({
        icon: "warning",
        title: `Cannot edit. Status: ${getStatusText(applicationStatus)}`,
      });
      return;
    }

    const meta = documentAPIMap[type];
    if (!meta) return;

    if (!studentPersonalInfoId) {
      Toast.fire({
        icon: "error",
        title: "Student information is not available.",
      });
      return;
    }

    const formData = new FormData();
    formData.append("Document", file);
    formData.append("StudentPersonalInformationId", studentPersonalInfoId);

    try {
      setErrors((prev) => ({ ...prev, [type]: null }));
      showBlockingLoader(`Uploading ${type}...`);

      await apiInstance.post(meta.uploadUrl, formData, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (event) => {
          if (!event.total) return;
          const percentage = Math.round((event.loaded * 100) / event.total);
          setUploadProgress((prev) => ({ ...prev, [type]: percentage }));
        },
      });

      Swal.close();

      try {
        const fileRes = await apiInstance.get(
          `${meta.uploadUrl}/${studentPersonalInfoId}`
        );
        const docId = fileRes?.data?.result?.id;

        if (docId) {
          const docDetailsRes = await apiInstance.get(
            `${meta.statusUrl}?DocId=${docId}`
          );
          const data = docDetailsRes?.data?.result;

          if (data) {
            const downloadUrl = data[meta.downloadKey];
            const viewUrl = data[meta.viewKey];

            setUploadedFiles((prev) => ({
              ...prev,
              [type]: {
                name: downloadUrl?.split("/").pop() || file.name,
                url: downloadUrl,
                viewUrl,
                docId: data.id,
                locked: !canEdit,
              },
            }));
          }
        }
      } catch (error) {
        setUploadedFiles((prev) => ({
          ...prev,
          [type]: {
            name: file.name,
            url: "#",
            viewUrl: "#",
            locked: !canEdit,
          },
        }));
      }

      Toast.fire({ icon: "success", title: `${type} uploaded` });
    } catch (err) {
      Swal.close();
      const message =
        err?.response?.data?.message || "Upload failed. Please try again.";
      setErrors((prev) => ({ ...prev, [type]: message }));
      Toast.fire({ icon: "error", title: message });
    } finally {
      setUploadProgress((prev) => ({ ...prev, [type]: null }));
    }
  };

  const validateAndUpload = (type, file) => {
    if (!file) return;

    if (!canEdit) {
      Toast.fire({
        icon: "warning",
        title: `Cannot edit. Status: ${getStatusText(applicationStatus)}`,
      });
      return;
    }

    const allowedTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    if (allowedTypes.includes(file.type)) {
      uploadFile(type, file);
    } else {
      const message = "Only PDF or DOCX files are allowed.";
      setErrors((prev) => ({ ...prev, [type]: message }));
      Toast.fire({ icon: "error", title: message });
    }
  };

  const handleRemoveFile = async (type) => {
    if (!canEdit) {
      Toast.fire({
        icon: "warning",
        title: `Cannot edit. Status: ${getStatusText(applicationStatus)}`,
      });
      return;
    }

    const meta = documentAPIMap[type];
    if (!meta) return;

    const docId = uploadedFiles[type]?.docId;
    if (!docId) {
      Toast.fire({ icon: "warning", title: "Document ID not found." });
      return;
    }

    const confirmation = await Swal.fire({
      title: `Delete ${type}?`,
      text: "This action cannot be undone.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, delete it",
      cancelButtonText: "Cancel",
    });

    if (!confirmation.isConfirmed) return;

    try {
      await apiInstance.delete(`${meta.deleteUrl}/${docId}`);
      setUploadedFiles((prev) => {
        const copy = { ...prev };
        delete copy[type];
        return copy;
      });
      Toast.fire({ icon: "success", title: `${type} deleted` });
    } catch (err) {
      const message =
        err?.response?.data?.message || "Error deleting document file.";
      setErrors((prev) => ({ ...prev, [type]: message }));
      Toast.fire({ icon: "error", title: message });
    }
  };

  const handleDrop = (event, type) => {
    event.preventDefault();

    if (!canEdit) {
      Toast.fire({
        icon: "warning",
        title: `Cannot edit. Status: ${getStatusText(applicationStatus)}`,
      });
      return;
    }

    const file = event.dataTransfer?.files?.[0];
    validateAndUpload(type, file);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    if (isPhDProgram) {
      const missing = phdRequiredTypes.filter((type) => !uploadedFiles[type]);
      if (missing.length > 0) {
        Swal.fire({
          icon: "warning",
          title: "Required Documents Missing",
          text: `Please upload: ${missing.join(", ")}`,
        });
        return;
      }
    }

    if (onContinue) onContinue();
  };

  const mobileSummary = documentTypes.map((type) => {
    const uploaded = !!uploadedFiles[type];
    const required = isPhDProgram && phdRequiredTypes.includes(type);
    return { t: type, uploaded, required };
  });

  if (loading) {
    return (
      <VigicaLoader
        variant="inline"
        size="md"
        text="Loading your Documents..."
      />
    );
  }

  return (
    <form
      className="academic-docs-form"
      onSubmit={handleSubmit}
      noValidate
      autoComplete="off"
    >
      <h2 className="academic-docs-title">Academic Documents</h2>

      {applicationStatus !== null && (
        <div
          className={`application-status ${getStatusText(applicationStatus)
            .toLowerCase()
            .replace(/\s+/g, "-")}`}
        >
          <p>
            Status: <strong>{getStatusText(applicationStatus)}</strong>
          </p>
        </div>
      )}

      <div className="academic-docs-desc">
        {isPhDProgram && (
          <div className="alert alert-info compact-alert mb-2">
            <strong>PhD Program:</strong> Research Proposal and Official
            Transcript are required.
          </div>
        )}

        {!canEdit && (
          <div className="alert alert-primary compact-alert mb-2">
            <strong>Notice:</strong> Editing disabled at current status.
          </div>
        )}

        Upload each required document as PDF or DOCX. Click a section to
        expand.
      </div>

      <div className="docs-summary-chips">
        {mobileSummary.map(({ t, uploaded, required }) => (
          <div
            key={t}
            className={`doc-chip ${uploaded ? "doc-chip--ok" : "doc-chip--pending"
              } ${required ? "doc-chip--required" : ""}`}
            onClick={() => handleToggle(t)}
          >
            <span className="doc-chip-label">
              {t === "Proof of English Proficiency" ? "English Proof" : t}
            </span>

            {required && <span className="doc-chip-req">*</span>}

            <span className="doc-chip-status">
              {uploaded ? "✓" : required ? "!" : "•"}
            </span>
          </div>
        ))}
      </div>

      <div className="docs-accordion-list">
        {documentTypes.map((type) => {
          const isOpen = expanded === type;
          const meta = uploadedFiles[type];
          const isRequired = isPhDProgram && phdRequiredTypes.includes(type);

          return (
            <div
              className={`accordion-item-doc ${isOpen ? "open" : ""} ${isRequired ? "required-doc" : ""
                }`}
              key={type}
            >
              <button
                type="button"
                className="accordion-header-doc"
                onClick={() => handleToggle(type)}
                aria-expanded={isOpen}
              >
                <span className="acc-title">
                  {type}
                  {isRequired && (
                    <span className="required-asterisk">*</span>
                  )}
                </span>

                <span className="acc-state">
                  {meta ? (
                    <span className="badge-uploaded">Uploaded</span>
                  ) : (
                    <span className="badge-missing">
                      {isRequired ? "Required" : "Pending"}
                    </span>
                  )}
                  <span className="chevron">{isOpen ? "▲" : "▼"}</span>
                </span>
              </button>

              {isOpen && (
                <div
                  className="accordion-body-doc"
                  onDrop={(event) => handleDrop(event, type)}
                  onDragOver={handleDragOver}
                >
                  <label
                    className={`upload-box-doc ${!canEdit ? "disabled" : ""
                      } ${meta ? "has-file" : ""}`}
                  >
                    <input
                      type="file"
                      accept=".pdf,.docx"
                      disabled={!canEdit}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        validateAndUpload(type, file);
                        event.target.value = "";
                      }}
                      className="hidden-input"
                    />

                    <div className="upload-prompt">
                      {canEdit
                        ? meta
                          ? "Replace file (PDF / DOCX)"
                          : "📎 Tap or drag a file here (PDF / DOCX)"
                        : "🔒 Editing disabled."}
                    </div>
                  </label>

                  {uploadProgress[type] !== null &&
                    uploadProgress[type] !== undefined && (
                      <div className="progress-wrapper">
                        <div className="progress-bar">
                          <div
                            className="progress-bar-fill"
                            style={{ width: `${uploadProgress[type]}%` }}
                          />
                        </div>
                        <span className="progress-text">
                          {uploadProgress[type]}%
                        </span>
                      </div>
                    )}

                  {errors[type] && (
                    <div className="error-text mt-1">{errors[type]}</div>
                  )}

                  {meta && (
                    <div className="sup-file-card acad-file-card">
                      <div className="sup-file-info">
                        <span
                          className="sup-file-name"
                          title={getViewLabel(type)}
                        >
                          {getViewLabel(type)}
                        </span>

                        <div className="sup-file-actions">

                          <a href={meta.viewUrl || meta.url || "#"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="sup-view-link"
                            aria-label={getViewLabel(type)}
                            onClick={(event) => {
                              const url = meta.viewUrl || meta.url;
                              if (!url || url === "#") {
                                event.preventDefault();
                                Toast.fire({
                                  icon: "warning",
                                  title: "Document link is not available.",
                                });
                              }
                            }}
                          >
                            Open
                          </a>

                          {!meta.locked && canEdit && (
                            <button
                              type="button"
                              className="sup-remove-btn"
                              onClick={() => handleRemoveFile(type)}
                              title={`Remove ${type}`}
                              aria-label={`Remove ${type}`}
                            >
                              ✖
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {type === "Research Proposal" && isRequired && (
                    <div className="research-hint">
                      Provide a concise proposal: objectives, methodology,
                      significance, expected outcomes (PDF/DOCX).
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="docs-footer form-footer non-fixed-footer">
        <button
          type="button"
          className="btn btn-outline-primary back-btn"
          onClick={onBack}
        >
          ← Back
        </button>

        <div className="inline-action-pair">
          <button type="submit" className="btn btn-primary next-btn">
            Continue →
          </button>
        </div>
      </div>
    </form>
  );
}