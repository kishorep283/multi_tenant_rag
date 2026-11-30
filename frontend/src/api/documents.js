import api from "./axios";

export const getDocumentStats = async () => {
    const response = await api.get("/rag/documents/stats/");
    return response.data;
};

export const getDocuments = async () => {
    const response = await api.get("/rag/documents/");
    return response.data;
};

export const uploadDocument = async (formData) => {
    const response = await api.post(
        "/rag/documents/upload/",
        formData,
        {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }
    );

    return response.data;
};