/** A file size for people: "840 KB", "2.4 MB". Shared by server pages and the upload widget. */
export const fileSize = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)
