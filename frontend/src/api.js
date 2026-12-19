import { Amplify } from "aws-amplify";
import {
  confirmSignUp,
  fetchAuthSession,
  getCurrentUser,
  signIn,
  signOut,
  signUp,
} from "aws-amplify/auth";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const USER_POOL_ID = import.meta.env.VITE_COGNITO_USER_POOL_ID || "";
const CLIENT_ID = import.meta.env.VITE_COGNITO_CLIENT_ID || "";

export const isCognitoConfigured = Boolean(USER_POOL_ID && CLIENT_ID);
export const isApiConfigured = Boolean(API_BASE_URL);

if (isCognitoConfigured) {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: USER_POOL_ID,
        userPoolClientId: CLIENT_ID,
      },
    },
  });
}

export async function getJwtIdToken() {
  if (!isCognitoConfigured) return null;
  try {
    const session = await fetchAuthSession();
    return session?.tokens?.idToken?.toString() || null;
  } catch {
    return null;
  }
}

export async function getSignedInMember() {
  if (!isCognitoConfigured) return null;
  try {
    const user = await getCurrentUser();
    return {
      userId: user.userId,
      username: user.username,
      email: user.signInDetails?.loginId || user.username,
    };
  } catch {
    return null;
  }
}

export async function signInMember(email, password) {
  return signIn({ username: email, password });
}

export async function signUpMember({ email, password, name, entityType }) {
  return signUp({
    username: email,
    password,
    options: {
      userAttributes: {
        email,
        name: name || email.split("@")[0],
        "custom:entityType": entityType || "individual",
        "custom:notifyTier": "ROUTE",
      },
    },
  });
}

export async function confirmMemberSignUp(email, code) {
  return confirmSignUp({ username: email, confirmationCode: code });
}

export async function signOutMember() {
  if (!isCognitoConfigured) return;
  return signOut();
}

export async function apiFetch(path, options = {}) {
  if (!API_BASE_URL) {
    throw new Error(
      "VITE_API_BASE_URL is not configured. Add your deployed HTTP API URL in frontend/.env."
    );
  }
  const token = await getJwtIdToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

export async function uploadFileToPresignedUrl(uploadUrl, file) {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type || "image/jpeg" },
    body: file,
  });
  if (!res.ok) {
    throw new Error(`Direct S3 upload failed (${res.status})`);
  }
}

/**
 * One-shot location read ONLY when user explicitly taps "Use Current Location Once".
 * Never registers background geolocation watchers (watchPosition is strictly forbidden).
 */
export function getCurrentLocationOnce() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is unavailable in this browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(new Error(err.message || "Could not read current location.")),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  });
}
