class ApiError(Exception):
    """Error that should be reported to the user with an HTTP status."""

    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status
