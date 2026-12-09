export class SearchError extends Error {
  constructor(code,message,status=502,providerStatus=null) {
    super(message);this.code=code;this.status=status;this.providerStatus=providerStatus;
  }
}
