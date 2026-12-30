---
title: Data files on Kubernetes
description: How to put source files in /data with a CronJob on a ReadWriteMany volume or a git-sync sidecar with an emptyDir.
---

# Data files on Kubernetes { #data }

The server reads its sources from files. On Kubernetes, something has to put them there.

The server notices a new file by its identity, size and time. So replace a file with a new one in
one of these ways:

- Write it under another name in the same directory and rename it (`mv`).
- Flip a symbolic link to a new directory.

Never write into the file the server reads: a read in between gets half of it. The user 10001 must
be able to read the files.

## A CronJob on a ReadWriteMany volume { #cronjob }

A job fetches the data on a schedule. It writes the data to a volume that the pivotkit pods mount
read-only. The job's pod and the server's pods may run on different nodes. So the volume must allow
ReadWriteMany, as NFS, CephFS or a cloud provider's file storage do. If the cluster's default class
does not allow it, set `storageClassName` to a class that does.

```yaml
--8<-- "kubernetes.example.yaml:data-volume"
```

```yaml
--8<-- "kubernetes.example.yaml:cronjob"
```

What the job does:

- It takes only HTTPS (`--proto '=https'`).
- It follows no redirects. A redirect would give an empty file.
- It stops at 50 MB. That is `limits.fileBytes`, the largest file the server reads.
- It replaces the data only after an answer 200 with content. On any failure the old file stays, and
  the job removes the temporary one.

When the data's host needs a credential, put the header line into the Secret `pivotkit-source`. The
job mounts it as a file and sends it with `-H @file`. Never put the credential in `SOURCE_URL` or in
an environment variable, since `kubectl describe` shows those:

```bash
printf 'Authorization: Bearer %s\n' "$(cat source.token)" > header
kubectl -n pivotkit create secret generic pivotkit-source --from-file=header=./header
rm header
```

The job runs as the user 10001 too, so the server can read the files it writes. Some NFS servers
ignore `fsGroup`. There the user 10001 must already be able to write to the volume's directory. The
storage's administrator sets that, or a provisioner option does.

Fetch the first data right after you apply the manifest, with `kubectl create job --from=cronjob/...`
[as shown in the setup](kubernetes.md#setup). Otherwise the source is missing until the schedule runs
the job. The job's image and command are an example. Any program that writes the file and renames
it does the job.

## A sidecar with an emptyDir { #sidecar }

!!! warning "Not run in a cluster"

    This setup follows git-sync's documentation and passes the schema check. Nobody has run it in a
    cluster yet. Check the flags against the documentation of the git-sync version you run.

A second container in the pod fetches the data into an `emptyDir`. The server's container mounts it
read-only. You need no ReadWriteMany storage. Each pod has its own copy and fetches it again after a
restart.

The example uses [git-sync](https://github.com/kubernetes/git-sync) (v4). It clones a Git repository
and flips a symbolic link to each new commit. Start from the [example manifest](kubernetes.md#manifest):

1. Remove the CronJob, its NetworkPolicy `pivotkit-fetch-data` and the volume claim `pivotkit-data`.
2. In the ConfigMap, point the source at the link.
3. Replace the Deployment's `data` volume, and add the container and its `/tmp`.

```json
"sales": { "file": "/data/git/current/sales.csv", "title": "Sales", "policy": { "fields": { "Region": "show", "Product": "show", "Customer": "hide" } } }
```

```yaml
      containers:
        - name: pivotkit
          # as in the example; its mount of data at /data stays readOnly: true
        - name: git-sync
          image: registry.k8s.io/git-sync/git-sync:v4.8.0
          args:
            - --repo=https://git.example.com/reports/data.git
            - --root=/data/git
            - --link=current
            - --period=5m
          securityContext:
            readOnlyRootFilesystem: true
            allowPrivilegeEscalation: false
            capabilities:
              drop: ["ALL"]
          resources:
            requests:
              cpu: 50m
              memory: 64Mi
            limits:
              memory: 256Mi
          volumeMounts:
            - name: data
              mountPath: /data
            # the image's HOME
            - name: git-tmp
              mountPath: /tmp
      volumes:
        - name: data
          emptyDir:
            sizeLimit: 1Gi
        - name: git-tmp
          emptyDir:
            sizeLimit: 64Mi
```

Mount the volume at the same path in both containers, so the link resolves the same way in each.

The server follows the link on every call. The next report reads the new commit after a flip. A call
that reads the file in the moment of the flip may fail once.

git-sync's image sets `HOME` to `/tmp`. With the read-only root file system, `/tmp` therefore needs
the `emptyDir`.

If you use `files.allowDirs`, the server resolves it once at start. It does not start while a
directory named there is missing, so name the volume's mount (`/data`), which exists from the start.
Do not name a directory git-sync makes later (`/data/git`) or the link (`/data/git/current`).

A private repository needs credentials: git-sync's `--password-file` or `--ssh-key-file`, from a
Secret. Over SSH, git may need a passwd entry for the user 10001. git-sync's `--add-user` adds one.
That was not tried here.

The policy `pivotkit` needs egress to the Git server on port 443, as for
[the issuer](kubernetes.md#oauth-egress). The policy holds for both containers of the pod.

Any other sidecar works the same way when it renames or flips a link.

The images of the CronJob and the sidecar are third-party images pinned by tag. Pin them by digest
(`image@sha256:...`) where you need the exact image every time, as for pivotkit's own.
