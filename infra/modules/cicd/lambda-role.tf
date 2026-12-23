# ---------------------------------------------------------------------------
# The role lambda.yml assumes. DECISIONS.md #21 — one least-privilege role per
# workflow, so a compromised workflow reaches only what that workflow needs.
#
# This one updates the code of exactly one function. It cannot create a
# function, change its configuration or its execution role, or touch anything
# else in the account.
#
# It CAN read the function's environment variables, the IP salt included:
# UpdateFunctionCode and GetFunction both return them, and the deploy needs
# both. Whoever may replace the code could read them anyway. There is no API key
# to find there (DECISIONS.md #49).
# ---------------------------------------------------------------------------

data "aws_iam_policy_document" "lambda_deploy_assume" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["${local.oidc_subject_prefix}:ref:refs/heads/${var.deploy_branch}"]
    }
  }
}

resource "aws_iam_role" "lambda_deploy" {
  name                 = "${var.project}-lambda-deploy"
  description          = "Assumed by lambda.yml on main. Updates the chat function's code only."
  assume_role_policy   = data.aws_iam_policy_document.lambda_deploy_assume.json
  max_session_duration = 3600
}

data "aws_iam_policy_document" "lambda_deploy" {
  # UpdateFunctionCode and nothing adjacent. Notably absent:
  # UpdateFunctionConfiguration (which could repoint environment variables at
  # an attacker's bucket) and PassRole (which could attach a different
  # execution role). Terraform owns configuration; this owns code.
  #
  # GetFunction is what `aws lambda wait function-updated-v2` polls. The smoke
  # test after it goes through CloudFront and needs no permission at all.
  statement {
    sid       = "UpdateChatFunctionCode"
    effect    = "Allow"
    actions   = ["lambda:UpdateFunctionCode", "lambda:GetFunction"]
    resources = [var.chat_function_arn]
  }
}

resource "aws_iam_role_policy" "lambda_deploy" {
  name   = "${var.project}-lambda-deploy"
  role   = aws_iam_role.lambda_deploy.id
  policy = data.aws_iam_policy_document.lambda_deploy.json
}

output "lambda_deploy_role_arn" {
  description = "role-to-assume in .github/workflows/lambda.yml."
  value       = aws_iam_role.lambda_deploy.arn
}
