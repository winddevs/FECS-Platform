import uvicorn


def main() -> None:
    uvicorn.run(
        "biba_image_protection.api:app",
        host="0.0.0.0",
        port=8080,
        log_level="info",
    )


if __name__ == "__main__":
    main()
