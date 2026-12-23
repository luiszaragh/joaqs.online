# ---------------------------------------------------------------------------
# Tells Luis when the chatbot is failing, throttled or timing out.
#
# The handler answers every failure with a polite sentence and HTTP 200, so
# nothing outside its log group looks wrong. Twice that hid a fault until
# somebody happened to look (DECISIONS.md #53 and #62).
#
# Free at this size: CloudWatch includes 10 alarms and 10 custom metrics, SNS
# 1,000 emails a month. This uses 3, 1, and hopefully none.
#
# Not in modules/observability, because that module lives in us-east-1 and an
# alarm can only notify a topic in its own region.
# ---------------------------------------------------------------------------

resource "aws_sns_topic" "alerts" {
  # checkov:skip=CKV_AWS_26:Same reason as the budget topic. CloudWatch cannot
  # publish through the AWS-managed SNS key, so encryption would need a
  # customer-managed key at about $1/month to protect an alarm name.
  name = "${var.project}-chat-alerts"
}

# AWS mails a confirmation link once. Nothing is delivered until it is clicked.
resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# Failures the handler caught: Bedrock, the corpus, the rate limiter, the view
# counter. All of them go through console.error, which writes the level into
# the line. A visitor who types ERROR in capitals sets it off too; that is a
# spare email, not a problem.
resource "aws_cloudwatch_log_metric_filter" "caught_errors" {
  name           = "${var.project}-chat-caught-errors"
  log_group_name = var.log_group_name
  pattern        = "ERROR"

  metric_transformation {
    namespace = var.project
    name      = "ChatCaughtErrors"
    value     = "1"
  }
}

locals {
  alarms = {
    crashed = {
      namespace   = "AWS/Lambda"
      metric      = "Errors"
      dimensions  = { FunctionName = var.function_name }
      description = "The chat function crashed or ran out of time."
    }
    throttled = {
      namespace   = "AWS/Lambda"
      metric      = "Throttles"
      dimensions  = { FunctionName = var.function_name }
      description = "Lambda refused calls to the chat function: a burst of traffic, or somebody hammering it."
    }
    caught-errors = {
      namespace   = aws_cloudwatch_log_metric_filter.caught_errors.metric_transformation[0].namespace
      metric      = aws_cloudwatch_log_metric_filter.caught_errors.metric_transformation[0].name
      dimensions  = {}
      description = "The chat function hit an error and hid it from the visitor. Look for ERROR in its log group."
    }
  }
}

# One failure is enough. With this little traffic, a total outage may be a
# single visitor who leaves.
resource "aws_cloudwatch_metric_alarm" "chat" {
  for_each = local.alarms

  alarm_name        = "${var.project}-chat-${each.key}"
  alarm_description = each.value.description

  namespace   = each.value.namespace
  metric_name = each.value.metric
  dimensions  = each.value.dimensions

  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = 1

  # No traffic means no data, and that is most of the day.
  treat_missing_data = "notBreaching"

  alarm_actions = [aws_sns_topic.alerts.arn]
}
