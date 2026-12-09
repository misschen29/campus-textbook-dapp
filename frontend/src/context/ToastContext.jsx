import { createContext, useContext, useState, useCallback } from "react";

const ToastContext = createContext(null);

/** 全局轻提示：交易提交/成功/失败时弹出，3.5s 自动消失 */
export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);

  const showToast = useCallback((msg, type = "info") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const colorMap = {
    info: "bg-slate-800 border-slate-600",
    success: "bg-emerald-900/90 border-emerald-500",
    error: "bg-rose-900/90 border-rose-500",
  };

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {toast && (
        <div
          key={toast.id}
          className={`fixed bottom-6 right-6 z-50 animate-fade-in rounded-xl border px-5 py-3 text-sm text-white shadow-2xl backdrop-blur ${colorMap[toast.type] || colorMap.info}`}
        >
          {toast.msg}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
