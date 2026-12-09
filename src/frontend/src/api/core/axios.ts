import { Constants } from "@/constants";
import { clearAccessToken, getAccessToken } from "@/lib/auth";
import {
  isCredentialEndpoint,
  shouldClearAccessToken,
} from "@/lib/auth-session.mjs";
import { getBackendBaseUrl } from "@/lib/backend-url.mjs";
import Axios, { AxiosError } from "axios";

const axios = Axios.create({
  headers: {
    "X-Requested-With": "XMLHttpRequest",
  },
});

axios.interceptors.request.use(
  (config) => {
    config.baseURL = getBackendBaseUrl();

    const token = getAccessToken();
    if (token && !isCredentialEndpoint(config.url)) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      delete config.headers.Authorization;
    }

    return config;
  },
  (error) => Promise.reject(error),
);

axios.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (
      shouldClearAccessToken(
        error.response?.status,
        error.config?.url,
        error.config?.headers?.Authorization,
        getAccessToken(),
      )
    ) {
      clearAccessToken();
    }

    return Promise.reject(error);
  },
);

export { axios };
