// frontend/src/pages/LoginPage.js
import React, { useEffect, useState } from "react";
import { EyeInvisibleOutlined, EyeOutlined } from "@ant-design/icons";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import logo from "../assets/logo_cty.png";
import logoKsnb from "../assets/logo_ksnb.png";
import API_URL from "../data/api";
import { getSession, saveSession } from "../utils/session";

const LoginPage = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [searchParams] = useSearchParams();
  const [error, setError] = useState(
    searchParams.has("expired")
      ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
      : ""
  );
  const [isLoading, setIsLoading] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const navigate = useNavigate();

  // Check for CapsLock
  useEffect(() => {
    const handleCapsLock = (event) => {
      // Trình duyệt tự điền mật khẩu có thể bắn keydown không có getModifierState
      setCapsLockOn(Boolean(event.getModifierState?.("CapsLock")));
    };

    window.addEventListener("keydown", handleCapsLock);
    window.addEventListener("keyup", handleCapsLock);

    return () => {
      window.removeEventListener("keydown", handleCapsLock);
      window.removeEventListener("keyup", handleCapsLock);
    };
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!username.trim() || !password) {
      setError("Vui lòng nhập mã nhân viên và mật khẩu.");
      return;
    }

    setError("");
    setIsLoading(true);
    try {
      const response = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const result = await response.json();

      if (result.success) {
        saveSession(result.data);
        navigate("/", { replace: true });
      } else {
        setError(result.message || "Đăng nhập thất bại. Vui lòng thử lại.");
      }
    } catch (err) {
      console.error("Login error:", err);
      setError("Không kết nối được máy chủ. Vui lòng thử lại sau.");
    } finally {
      setIsLoading(false);
    }
  };

  if (getSession()) return <Navigate to="/" replace />;

  return (
    <main
      className="d-flex align-items-center justify-content-center min-vh-100"
      style={{
        background:
          "linear-gradient(135deg,#0f172a 0%,#0b3d91 50%,#0f172a 100%)",
      }}
    >
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-md-10 col-lg-8">
            <div
              className="d-flex shadow-lg rounded overflow-hidden"
              style={{ background: "rgba(255,255,255,0.02)" }}
            >
              <div
                className="d-none d-md-flex col-md-5 p-4 flex-column justify-content-center"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.01))",
                }}
              >
                <div className="d-flex align-items-center gap-3 mb-4">
                  {[
                    { src: logo, alt: "Việt Long Hưng" },
                    { src: logoKsnb, alt: "Kiểm soát nội bộ" },
                  ].map((item) => (
                    <img
                      key={item.alt}
                      src={item.src}
                      alt={item.alt}
                      style={{
                        height: 66,
                        width: "auto",
                        filter: "saturate(1.4) contrast(1.05)",
                        background: "#fff",
                        padding: 6,
                        borderRadius: 8,
                        boxShadow: "0 6px 20px rgba(0,0,0,0.18)",
                      }}
                    />
                  ))}
                </div>
                <h2 className="text-white">Kiểm soát nội bộ</h2>
                <p className="text-white-50">
                  Chấm điểm và theo dõi khắc phục của các bộ phận.
                </p>
              </div>

              <div className="col-12 col-md-7 p-4 bg-white">
                <div className="px-3">
                  <h3 className="mb-1">Đăng nhập</h3>
                  <p className="text-muted small">
                    Nhập mã nhân viên và mật khẩu để tiếp tục
                  </p>

                  <form onSubmit={handleSubmit} noValidate>
                    <div className="mb-3">
                      <label className="form-label" htmlFor="username">
                        Mã nhân viên
                      </label>
                      <div className="input-group">
                        <span className="input-group-text bg-light border-0">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="16"
                            height="16"
                            fill="currentColor"
                            viewBox="0 0 16 16"
                            aria-hidden="true"
                          >
                            <path d="M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
                            <path d="M14 14s-1-4-6-4-6 4-6 4 1 0 6 0 6 0 6 0z" />
                          </svg>
                        </span>
                        <input
                          id="username"
                          name="username"
                          className="form-control"
                          inputMode="numeric"
                          autoComplete="username"
                          placeholder="12345"
                          autoFocus
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="mb-3">
                      <label className="form-label" htmlFor="password">
                        Mật khẩu
                      </label>
                      <div className="input-group">
                        <span className="input-group-text bg-light border-0">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="16"
                            height="16"
                            fill="currentColor"
                            viewBox="0 0 16 16"
                            aria-hidden="true"
                          >
                            <path d="M8 1a3 3 0 0 0-3 3v2h6V4a3 3 0 0 0-3-3z" />
                            <path d="M3 7v6a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V7H3z" />
                          </svg>
                        </span>
                        <input
                          id="password"
                          name="password"
                          className="form-control"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          placeholder="*******"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="input-group-text bg-light border-0"
                          aria-label={
                            showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"
                          }
                          onClick={() => setShowPassword((show) => !show)}
                        >
                          {showPassword ? (
                            <EyeInvisibleOutlined />
                          ) : (
                            <EyeOutlined />
                          )}
                        </button>
                      </div>
                      {capsLockOn && (
                        <div className="form-text text-danger">
                          CAPSLOCK đang bật
                        </div>
                      )}
                    </div>

                    <div className="d-grid">
                      <button
                        type="submit"
                        className="btn btn-primary btn-lg"
                        disabled={isLoading}
                      >
                        {isLoading ? "Đang đăng nhập..." : "Đăng nhập"}
                      </button>
                    </div>

                    {error && (
                      <div className="mt-3">
                        <div className="alert alert-danger py-2" role="alert">
                          {error}
                        </div>
                      </div>
                    )}
                  </form>

                  <div className="text-center mt-4 small text-muted">
                    © {new Date().getFullYear()} Việt Long Hưng
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};

export default LoginPage;
