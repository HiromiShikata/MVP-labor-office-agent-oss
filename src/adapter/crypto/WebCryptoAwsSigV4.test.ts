import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createAwsSigV4Headers } from "./WebCryptoAwsSigV4";

Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });

describe("createAwsSigV4Headers", () => {
  it("matches the AWS IAM ListUsers published signature example", async () => {
    const headers = await createAwsSigV4Headers({
      method: "GET",
      url: new URL("https://iam.amazonaws.com/?Action=ListUsers&Version=2010-05-08"),
      region: "us-east-1",
      service: "iam",
      accessKeyId: "AKIDEXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
      headers: { "content-type": "application/x-www-form-urlencoded; charset=utf-8" },
      body: "",
      amzDate: "20150830T123600Z",
    });

    expect(headers).toEqual({
      "x-amz-date": "20150830T123600Z",
      "x-amz-content-sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      authorization:
        "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/iam/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=5d672d79c15b13162d9279b0855cfba6789a8edb4c82c400e06b5924a6f2b5d7",
    });
  });
});
