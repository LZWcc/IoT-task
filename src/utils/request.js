const BASE_URL =
  (typeof import.meta !== "undefined" &&
    import.meta.env &&
    import.meta.env.VITE_API_BASE_URL) ||
  ""

const defaultConfig = {
  baseURL: BASE_URL,
  timeout: 15000,
  tokenKey: "token",
  tokenHeader: "Authorization",
  withLoading: false,
  loadingTitle: "加载中...",
}

const requestInterceptors = []
const responseInterceptors = []

const normalizeUrl = (baseURL, url) => {
  if (!url) return baseURL
  if (/^https?:\/\//.test(url)) return url
  if (!baseURL) return url
  return `${baseURL.replace(/\/$/, "")}/${url.replace(/^\//, "")}`
}

const showLoading = (title) => {
  uni.showLoading({ title: title || defaultConfig.loadingTitle, mask: true })
}

const hideLoading = () => {
  uni.hideLoading()
}

const buildHeaders = (
  customHeaders = {},
  tokenKey = defaultConfig.tokenKey,
  tokenHeader = defaultConfig.tokenHeader,
) => {
  const headers = { ...customHeaders }
  const token = uni.getStorageSync(tokenKey)

  if (token && !headers[tokenHeader]) {
    headers[tokenHeader] = token.startsWith("Bearer ")
      ? token
      : `Bearer ${token}`
  }

  return headers
}

const applyRequestInterceptors = async (config) => {
  let nextConfig = { ...config }

  for (const interceptor of requestInterceptors) {
    if (typeof interceptor !== "function") continue
    nextConfig = (await interceptor(nextConfig)) || nextConfig
  }

  return nextConfig
}

const applyResponseInterceptors = async (response) => {
  let nextResponse = response

  for (const interceptor of responseInterceptors) {
    if (typeof interceptor !== "function") continue
    nextResponse = (await interceptor(nextResponse)) || nextResponse
  }

  return nextResponse
}

const parseErrorMessage = (err, fallback = "请求失败，请稍后重试") => {
  if (!err) return fallback
  if (typeof err === "string") return err
  if (err.data && typeof err.data === "object") {
    return err.data.message || err.data.msg || fallback
  }
  return err.message || fallback
}

const request = async (config = {}) => {
  const merged = {
    ...defaultConfig,
    method: "GET",
    headers: {},
    showError: true,
    ...config,
  }

  const finalConfig = await applyRequestInterceptors({
    ...merged,
    headers: buildHeaders(merged.headers, merged.tokenKey, merged.tokenHeader),
    url: normalizeUrl(merged.baseURL, merged.url),
  })

  const shouldLoading = Boolean(finalConfig.withLoading)

  if (shouldLoading) {
    showLoading(finalConfig.loadingTitle)
  }

  try {
    const requestResult = await uni.request({
      url: finalConfig.url,
      method: finalConfig.method,
      data: finalConfig.data,
      header: finalConfig.headers,
      timeout: finalConfig.timeout,
    })

    let error = null
    let result = null

    if (Array.isArray(requestResult)) {
      ;[error, result] = requestResult
    } else {
      result = requestResult
    }

    if (error) {
      throw error
    }

    if (!result) {
      throw new Error("请求失败，未获取到响应结果")
    }

    const statusCode = result.statusCode
    const ok = statusCode >= 200 && statusCode < 300

    if (!ok) {
      const httpError = {
        message: `HTTP ${statusCode}`,
        statusCode,
        data: result.data,
        response: result,
      }
      throw httpError
    }

    const axiosLikeResponse = {
      data: result.data,
      status: statusCode,
      headers: result.header,
      config: finalConfig,
      raw: result,
    }

    return await applyResponseInterceptors(axiosLikeResponse)
  } catch (err) {
    if (finalConfig.showError !== false) {
      uni.showToast({ title: parseErrorMessage(err), icon: "none" })
    }
    throw err
  } finally {
    if (shouldLoading) {
      hideLoading()
    }
  }
}

const get = (url, config = {}) => {
  return request({ ...config, url, method: "GET" })
}

const post = (url, data, config = {}) => {
  return request({ ...config, url, data, method: "POST" })
}

const put = (url, data, config = {}) => {
  return request({ ...config, url, data, method: "PUT" })
}

const del = (url, data, config = {}) => {
  return request({ ...config, url, data, method: "DELETE" })
}

const useRequestInterceptor = (fn) => {
  if (typeof fn === "function") {
    requestInterceptors.push(fn)
  }
}

const useResponseInterceptor = (fn) => {
  if (typeof fn === "function") {
    responseInterceptors.push(fn)
  }
}

const setRequestConfig = (nextConfig = {}) => {
  Object.assign(defaultConfig, nextConfig)
}

export {
  request,
  get,
  post,
  put,
  del as delete,
  useRequestInterceptor,
  useResponseInterceptor,
  setRequestConfig,
}

export default {
  request,
  get,
  post,
  put,
  delete: del,
  useRequestInterceptor,
  useResponseInterceptor,
  setRequestConfig,
}
