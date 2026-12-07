import axios from "axios";
import { useCallback, useEffect } from "react";
import { useAuth } from "@clerk/react";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const api = axios.create({ baseURL: API, timeout: 20000 });

export function errMsg(e, fallback = "Something went wrong. Please try again.") {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d) && d[0]?.msg) return d[0].msg.replace(/^Value error, /, "");
  if (e?.code === "ECONNABORTED" || e?.message === "Network Error") return "Network is slow or offline. Please try again.";
  return fallback;
}

export function useApi() {
  const { getToken } = useAuth();
  return useCallback(
    async (method, url, { data, params } = {}) => {
      const token = await getToken();
      const res = await api.request({ method, url, data, params, headers: { Authorization: `Bearer ${token}` } });
      return res.data;
    },
    [getToken],
  );
}

export function usePolling(load, ms = 15000) {
  useEffect(() => {
    load();
    const id = setInterval(() => {
      if (!document.hidden) load();
    }, ms);
    return () => clearInterval(id);
  }, [load, ms]);
}

const KEY = "cq_my_requests";
export const myRequests = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
};
export const rememberRequest = (r) => {
  const list = [r, ...myRequests().filter((x) => x.token !== r.token)].slice(0, 10);
  localStorage.setItem(KEY, JSON.stringify(list));
};
