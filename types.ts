export interface MediaObject {
  key: string;
  contentType: string;
  data: ArrayBuffer;
  sizeBytes: number;
}

export interface MediaStorageAdapter {
  readonly providerName: string;
  putObject(key: string, data: ArrayBuffer, contentType: string): Promise<void>;
  getObject(key: string): Promise<MediaObject | null>;
  listObjects(): Promise<string[]>;
  deleteObject(key: string): Promise<void>;
}
