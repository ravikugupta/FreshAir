#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# gcp-setup.sh — One-shot provisioning script for FreshAir on GCP
#
# Usage:
#   chmod +x gcp-setup.sh
#   ./gcp-setup.sh
#
# What it does:
#   1.  Creates a new GCP project (or uses an existing one)
#   2.  Links a billing account
#   3.  Enables required APIs
#   4.  Creates an Artifact Registry Docker repo
#   5.  Creates Secret Manager secrets
#   6.  Grants Cloud Build the IAM roles it needs
#   7.  Creates a Cloud Build trigger connected to your GitHub repo
#
# Prerequisites:
#   - gcloud CLI installed and authenticated (`gcloud auth login`)
#   - A GCP billing account ID (run: gcloud billing accounts list)
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

# ── Configuration ─────────────────────────────────────────────────────────────
PROJECT_ID="${PROJECT_ID:-freshair-app}"
REGION="${REGION:-us-central1}"
SERVICE_NAME="freshair"
REPO_NAME="freshair-repo"
GITHUB_OWNER="ravikugupta"
GITHUB_REPO="FreshAir"
BRANCH_PATTERN="^main$"

# ─────────────────────────────────────────────────────────────────────────────

BOLD="\033[1m"
GREEN="\033[0;32m"
YELLOW="\033[1;33m"
CYAN="\033[0;36m"
RESET="\033[0m"

info()    { echo -e "${CYAN}[INFO]${RESET}  $*"; }
success() { echo -e "${GREEN}[OK]${RESET}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${RESET}  $*"; }
header()  { echo -e "\n${BOLD}═══ $* ═══${RESET}"; }

# ── Step 0: Verify gcloud is installed ────────────────────────────────────────
header "Prerequisites"
if ! command -v gcloud &>/dev/null; then
  echo "gcloud CLI not found. Install it from: https://cloud.google.com/sdk/docs/install"
  exit 1
fi
success "gcloud found: $(gcloud --version 2>&1 | head -1)"

# ── Step 1: Create / select GCP project ───────────────────────────────────────
header "GCP Project"
if gcloud projects describe "${PROJECT_ID}" &>/dev/null; then
  warn "Project '${PROJECT_ID}' already exists — using it."
else
  info "Creating project '${PROJECT_ID}'..."
  gcloud projects create "${PROJECT_ID}" --name="FreshAir"
  success "Project '${PROJECT_ID}' created."
fi

gcloud config set project "${PROJECT_ID}"

# ── Step 2: Link billing account ──────────────────────────────────────────────
header "Billing"
BILLING_ACCOUNTS=$(gcloud billing accounts list --format="value(name)" 2>/dev/null || true)
if [[ -z "${BILLING_ACCOUNTS}" ]]; then
  warn "No billing accounts found. Cloud Run requires billing to be enabled."
  warn "Visit https://console.cloud.google.com/billing and link an account, then re-run this script."
  exit 1
fi

# Use first billing account found (or set BILLING_ACCOUNT env var to override)
BILLING_ACCOUNT="${BILLING_ACCOUNT:-$(echo "$BILLING_ACCOUNTS" | head -1)}"
info "Linking billing account: ${BILLING_ACCOUNT}"
gcloud billing projects link "${PROJECT_ID}" --billing-account="${BILLING_ACCOUNT}"
success "Billing linked."

# ── Step 3: Enable required APIs ──────────────────────────────────────────────
header "Enabling APIs"
APIS=(
  "run.googleapis.com"
  "cloudbuild.googleapis.com"
  "artifactregistry.googleapis.com"
  "secretmanager.googleapis.com"
)
for api in "${APIS[@]}"; do
  info "Enabling ${api}..."
  gcloud services enable "${api}" --project="${PROJECT_ID}"
done
success "All APIs enabled."

# ── Step 4: Create Artifact Registry repository ───────────────────────────────
header "Artifact Registry"
if gcloud artifacts repositories describe "${REPO_NAME}" \
     --location="${REGION}" --project="${PROJECT_ID}" &>/dev/null; then
  warn "Artifact Registry repo '${REPO_NAME}' already exists."
else
  info "Creating Docker repository '${REPO_NAME}' in ${REGION}..."
  gcloud artifacts repositories create "${REPO_NAME}" \
    --repository-format=docker \
    --location="${REGION}" \
    --description="FreshAir container images" \
    --project="${PROJECT_ID}"
  success "Artifact Registry repo created."
fi

# Authenticate Docker to push images
gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet
success "Docker auth configured for ${REGION}-docker.pkg.dev"

# ── Step 5: Create Secret Manager secrets ─────────────────────────────────────
header "Secret Manager"

create_secret_if_missing() {
  local secret_name=$1
  local prompt_text=$2

  if gcloud secrets describe "${secret_name}" --project="${PROJECT_ID}" &>/dev/null; then
    warn "Secret '${secret_name}' already exists — skipping creation."
    warn "To update it: gcloud secrets versions add ${secret_name} --data-file=-"
  else
    info "Creating secret '${secret_name}'..."
    gcloud secrets create "${secret_name}" \
      --replication-policy="automatic" \
      --project="${PROJECT_ID}"

    echo ""
    echo -e "${YELLOW}${prompt_text}${RESET}"
    read -rsp "  Paste the value (input hidden): " secret_value
    echo ""

    printf '%s' "${secret_value}" | gcloud secrets versions add "${secret_name}" \
      --data-file=- \
      --project="${PROJECT_ID}"
    success "Secret '${secret_name}' stored."
  fi
}

create_secret_if_missing "GEMINI_API_KEY" \
  "Enter your Gemini API key (from https://aistudio.google.com):"

create_secret_if_missing "GOOGLE_MAPS_API_KEY" \
  "Enter your Google Maps Platform API key (server-side: Geocoding + Air Quality):"

create_secret_if_missing "VITE_GOOGLE_MAPS_API_KEY" \
  "Enter your Google Maps Platform API key for the browser client (can be the same key, restricted to your Cloud Run domain):"

# ── Step 6: Grant Cloud Build IAM roles ───────────────────────────────────────
header "IAM Roles"
PROJECT_NUMBER=$(gcloud projects describe "${PROJECT_ID}" --format="value(projectNumber)")
CLOUDBUILD_SA="${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com"

info "Granting Cloud Build service account the required roles..."
ROLES=(
  "roles/run.admin"
  "roles/iam.serviceAccountUser"
  "roles/artifactregistry.writer"
  "roles/secretmanager.secretAccessor"
)
for role in "${ROLES[@]}"; do
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${CLOUDBUILD_SA}" \
    --role="${role}" \
    --condition=None \
    --quiet
  info "  Granted: ${role}"
done
success "IAM roles granted to Cloud Build SA."

# ── Step 7: Create Cloud Build trigger ────────────────────────────────────────
header "Cloud Build Trigger"

TRIGGER_NAME="${SERVICE_NAME}-main-deploy"
if gcloud builds triggers describe "${TRIGGER_NAME}" --project="${PROJECT_ID}" &>/dev/null; then
  warn "Trigger '${TRIGGER_NAME}' already exists."
else
  info "Creating Cloud Build trigger for ${GITHUB_OWNER}/${GITHUB_REPO} (branch: main)..."

  echo ""
  warn "GitHub connection: If you haven't connected GitHub to Cloud Build yet,"
  warn "you must do so in the Console first:"
  warn "  https://console.cloud.google.com/cloud-build/triggers/connect?project=${PROJECT_ID}"
  warn "Press ENTER when done (or if already connected)."
  read -r

  gcloud builds triggers create github \
    --name="${TRIGGER_NAME}" \
    --repo-name="${GITHUB_REPO}" \
    --repo-owner="${GITHUB_OWNER}" \
    --branch-pattern="${BRANCH_PATTERN}" \
    --build-config="cloudbuild.yaml" \
    --project="${PROJECT_ID}"

  success "Cloud Build trigger '${TRIGGER_NAME}' created."
fi

# ── Summary ───────────────────────────────────────────────────────────────────
header "Setup Complete 🎉"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/${SERVICE_NAME}"

echo ""
echo -e "${BOLD}Next steps:${RESET}"
echo "  1. Push your code to GitHub (main branch) to trigger the first build:"
echo "       git push origin main"
echo ""
echo "  2. Watch the build:"
echo "       https://console.cloud.google.com/cloud-build/builds?project=${PROJECT_ID}"
echo ""
echo "  3. After a successful deploy, your app will be live at:"
echo "       gcloud run services describe ${SERVICE_NAME} --region=${REGION} --project=${PROJECT_ID} --format='value(status.url)'"
echo ""
echo -e "  ${CYAN}Image:${RESET}   ${IMAGE}"
echo -e "  ${CYAN}Region:${RESET}  ${REGION}"
echo -e "  ${CYAN}Project:${RESET} ${PROJECT_ID}"
echo ""
