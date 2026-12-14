"""사진 버킷이 없으면 만들고 CORS를 설정함(migrate 서비스에서 실행). 저장소가 늦게 켜질 수 있어 재시도함."""

import json
import os
import sys
import time

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

bucket = os.environ["PHOTO_BUCKET"]
origins = [o.strip() for o in os.environ["PHOTO_CORS_ORIGINS"].split(",") if o.strip()]
s3 = boto3.client(
    "s3",
    endpoint_url=os.environ["AWS_ENDPOINT_URL_S3"],
    region_name=os.environ["AWS_REGION"],
    config=Config(signature_version="s3v4", connect_timeout=3, read_timeout=10, retries={"max_attempts": 1}),
)

for attempt in range(1, 31):
    try:
        try:
            s3.head_bucket(Bucket=bucket)
            print(f"bucket exists: {bucket}")
        except ClientError:
            s3.create_bucket(Bucket=bucket)
            print(f"bucket created: {bucket}")
        break
    except (BotoCoreError, ClientError) as error:
        print(f"attempt {attempt}: {type(error).__name__}", file=sys.stderr)
        time.sleep(2)
else:
    sys.exit("bucket preparation failed")

rules = {
    "CORSRules": [
        {
            "AllowedOrigins": origins,
            "AllowedMethods": ["GET", "PUT", "HEAD"],
            "AllowedHeaders": ["*"],
            "ExposeHeaders": ["ETag"],
            "MaxAgeSeconds": 3000,
        }
    ]
}
try:
    s3.put_bucket_cors(Bucket=bucket, CORSConfiguration=rules)
    print("cors set:", json.dumps(s3.get_bucket_cors(Bucket=bucket)["CORSRules"]))
except (BotoCoreError, ClientError) as error:
    sys.exit(f"cors setting failed: {type(error).__name__}: {error}")
